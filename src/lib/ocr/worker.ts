import { DetectDocumentTextCommand, TextractClient } from "@aws-sdk/client-textract";
import { prisma } from "@/lib/prisma";
import { readStoredDocument } from "@/lib/storage/supabaseS3";
import { assessIdentityText } from "./findings";

export async function processDocumentAssessment() {
  if (process.env.OCR_ENABLED !== "true") return { processed: false };
  const accessKeyId = process.env.OCR_AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.OCR_AWS_SECRET_ACCESS_KEY;
  const region = process.env.OCR_AWS_REGION;
  if (!accessKeyId || !secretAccessKey || !region) throw new Error("OCR credentials are not configured.");
  const job = await prisma.documentAssessment.findFirst({ where: { status: "QUEUED" }, orderBy: { createdAt: "asc" } });
  if (!job) return { processed: false };
  const claimed = await prisma.documentAssessment.updateMany({
    where: { id: job.id, status: "QUEUED" }, data: { status: "PROCESSING" },
  });
  if (!claimed.count) return { processed: false };

  const client = new TextractClient({
    region, maxAttempts: 1,
    credentials: { accessKeyId, secretAccessKey, sessionToken: process.env.OCR_AWS_SESSION_TOKEN },
  });
  try {
    const doc = job.scope === "AGENT"
      ? await prisma.agentDocument.findUnique({ where: { id: job.documentId }, select: { fileUrl: true } })
      : await prisma.document.findUnique({ where: { id: job.documentId }, select: { fileUrl: true } });
    if (doc?.fileUrl !== job.fileUrl) {
      await prisma.documentAssessment.update({
        where: { id: job.id }, data: { status: "REVIEW", reason: "The file was replaced before assessment." },
      });
      return { processed: true };
    }
    const file = await readStoredDocument(job.fileUrl);
    if (!file.Body || (file.ContentLength ?? 0) > 5_000_000) throw new Error("File format or size not supported.");
    const bytes = await file.Body.transformToByteArray();
    const result = await client.send(new DetectDocumentTextCommand({ Document: { Bytes: bytes } }), {
      abortSignal: AbortSignal.timeout(12_000),
    });
    const lines = result.Blocks?.flatMap((block) => block.BlockType === "LINE" && block.Text
      ? [{ text: block.Text, confidence: block.Confidence }] : []) ?? [];
    await prisma.documentAssessment.update({
      where: { id: job.id }, data: { ...assessIdentityText(lines), status: "ASSESSED" },
    });
  } catch {
    await prisma.documentAssessment.update({
      where: { id: job.id }, data: { status: "REVIEW", reason: "Could not assess this file. Review the document manually." },
    });
  } finally {
    client.destroy();
  }
  return { processed: true };
}
