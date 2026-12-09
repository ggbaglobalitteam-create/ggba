import { DetectDocumentTextCommand, TextractClient } from "@aws-sdk/client-textract";
import { prisma } from "@/lib/prisma";
import { readStoredDocument } from "@/lib/storage/supabaseS3";
import { assessIdentityText } from "./findings";
import { assessWithGemini } from "./gemini";
import { isIdentityDocument } from "./identity";
import { ocrEnabled } from "./queue";

const maxFileSize = 5 * 1024 * 1024;

export async function processDocumentAssessment() {
  if (!ocrEnabled()) return { processed: false };
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  // Recover claims interrupted by a worker timeout without allowing two live claims.
  const staleBefore = new Date(Date.now() - 5 * 60_000);
  const job = await prisma.documentAssessment.findFirst({
    where: { OR: [{ status: "QUEUED" }, { status: "PROCESSING", updatedAt: { lt: staleBefore } }] },
    orderBy: { createdAt: "asc" },
  });
  if (!job) return { processed: false };
  const claimTime = new Date();
  const claimed = await prisma.documentAssessment.updateMany({
    where: { id: job.id, status: job.status, updatedAt: job.updatedAt },
    data: { status: "PROCESSING", updatedAt: claimTime },
  });
  if (!claimed.count) return { processed: false };
  const claim = { id: job.id, status: "PROCESSING", updatedAt: claimTime };

  try {
    const doc = job.scope === "AGENT"
      ? await prisma.agentDocument.findFirst({ where: { id: job.documentId, type: "IDENTITY_DOCUMENT" }, select: { fileUrl: true } })
      : await prisma.document.findFirst({ where: { id: job.documentId }, select: { fileUrl: true, documentId: true, name: true } });
    if (!doc || doc.fileUrl !== job.fileUrl || !job.fileUrl.startsWith("/api/secure-files/") ||
        ("documentId" in doc && !isIdentityDocument(doc.documentId, doc.name))) {
      await prisma.documentAssessment.updateMany({
        where: claim, data: { status: "REVIEW", reason: "The identity file is no longer available for assessment." },
      });
      return { processed: true };
    }
    const file = await readStoredDocument(job.fileUrl);
    if (!file.Body || (file.ContentLength ?? 0) > maxFileSize) throw new Error("Unsupported file size");
    const bytes = await file.Body.transformToByteArray();
    if (!bytes.length || bytes.length > maxFileSize) throw new Error("Unsupported file size");

    if (geminiKey) {
      const result = await assessWithGemini(bytes, geminiKey);
      await prisma.documentAssessment.updateMany({ where: claim, data: result });
    } else {
      const client = new TextractClient({
        region: process.env.OCR_AWS_REGION,
        maxAttempts: 1,
        credentials: {
          accessKeyId: process.env.OCR_AWS_ACCESS_KEY_ID!,
          secretAccessKey: process.env.OCR_AWS_SECRET_ACCESS_KEY!,
          sessionToken: process.env.OCR_AWS_SESSION_TOKEN,
        },
      });
      try {
        const result = await client.send(new DetectDocumentTextCommand({ Document: { Bytes: bytes } }), {
          abortSignal: AbortSignal.timeout(12_000),
        });
        const lines = result.Blocks?.flatMap((block) => block.BlockType === "LINE" && block.Text
          ? [{ text: block.Text, confidence: block.Confidence }] : []) ?? [];
        await prisma.documentAssessment.updateMany({
          where: claim, data: { ...assessIdentityText(lines), status: "ASSESSED" },
        });
      } finally {
        client.destroy();
      }
    }
  } catch {
    await prisma.documentAssessment.updateMany({
      where: claim,
      data: { status: "REVIEW", reason: "The automatic assessment could not complete. Review this file manually or retry.", readability: null, expiresOn: null, confidence: null },
    });
  }
  return { processed: true };
}
