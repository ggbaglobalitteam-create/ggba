import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { prisma } from "@/lib/prisma";

const inputSchema = z.object({ scope: z.enum(["APPLICATION", "AGENT"]), id: z.string().min(1).max(100) });

async function findDocument({ scope, id }: z.infer<typeof inputSchema>) {
  return scope === "AGENT"
    ? prisma.agentDocument.findFirst({ where: { id, type: "IDENTITY_DOCUMENT" }, select: { fileUrl: true } })
    : prisma.document.findFirst({
      where: { id, documentId: { not: "submitted-form-pdf" } },
      select: { fileUrl: true },
    });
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
  return NextResponse.json({ enabled: process.env.OCR_ENABLED === "true", result });
}

export async function POST(request: Request) {
  if (getSessionRole(await requireSession()) !== "ADMIN") return jsonError(403, "Forbidden");
  if (process.env.OCR_ENABLED !== "true") return jsonError(503, "OCR is disabled.");
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Choose an identity document.");
  const file = await findDocument(parsed.data);
  if (!file?.fileUrl?.startsWith("/api/secure-files/")) return jsonError(400, "A private identity document is required.");
  await prisma.documentAssessment.createMany({
    data: [{ scope: parsed.data.scope, documentId: parsed.data.id, fileUrl: file.fileUrl }],
    skipDuplicates: true,
  });
  return NextResponse.json({ ok: true }, { status: 202 });
}
