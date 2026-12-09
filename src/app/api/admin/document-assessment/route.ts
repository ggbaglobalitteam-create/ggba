import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { prisma } from "@/lib/prisma";
import { isIdentityDocument } from "@/lib/ocr/identity";
import { ocrEnabled, queueDocumentAssessment } from "@/lib/ocr/queue";

export const dynamic = "force-dynamic";

const inputSchema = z.object({ scope: z.enum(["APPLICATION", "AGENT"]), id: z.string().min(1).max(100) });

async function findDocument({ scope, id }: z.infer<typeof inputSchema>) {
  if (scope === "AGENT") {
    return prisma.agentDocument.findFirst({ where: { id, type: "IDENTITY_DOCUMENT" }, select: { fileUrl: true } });
  }
  const doc = await prisma.document.findUnique({ where: { id }, select: { fileUrl: true, documentId: true, name: true } });
  return doc && isIdentityDocument(doc.documentId, doc.name) ? doc : null;
}

export async function GET(request: Request) {
  if (getSessionRole(await requireSession()) !== "ADMIN") return jsonError(403, "Forbidden");
  const parsed = inputSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return jsonError(400, "Choose an identity document.");
  const file = await findDocument(parsed.data);
  const result = file?.fileUrl ? await prisma.documentAssessment.findUnique({
    where: { scope_documentId_fileUrl: { scope: parsed.data.scope, documentId: parsed.data.id, fileUrl: file.fileUrl } },
    select: { status: true, confidence: true, readability: true, expiresOn: true, reason: true },
  }) : null;
  return NextResponse.json({ enabled: ocrEnabled(), fileUrl: file?.fileUrl ?? null, result });
}

export async function POST(request: Request) {
  if (getSessionRole(await requireSession()) !== "ADMIN") return jsonError(403, "Forbidden");
  if (!ocrEnabled()) return jsonError(503, "OCR is disabled.");
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Choose an identity document.");
  const file = await findDocument(parsed.data);
  const fileUrl = file?.fileUrl;
  if (!fileUrl?.startsWith("/api/secure-files/")) return jsonError(400, "A private identity document is required.");
  await prisma.$transaction(async (tx) => {
    await queueDocumentAssessment(tx, parsed.data.scope, parsed.data.id, fileUrl);
    await tx.documentAssessment.updateMany({
      where: { scope: parsed.data.scope, documentId: parsed.data.id, fileUrl, status: "REVIEW" },
      data: { status: "QUEUED", reason: null, readability: null, expiresOn: null, confidence: null },
    });
  });
  return NextResponse.json({ ok: true }, { status: 202 });
}
