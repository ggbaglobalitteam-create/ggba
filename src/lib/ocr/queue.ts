import type { Prisma } from "@prisma/client";

export function ocrEnabled() {
  return process.env.OCR_ENABLED === "true" && Boolean(
    process.env.GEMINI_API_KEY?.trim() ||
    (process.env.OCR_AWS_ACCESS_KEY_ID && process.env.OCR_AWS_SECRET_ACCESS_KEY && process.env.OCR_AWS_REGION)
  );
}

export async function queueDocumentAssessment(
  tx: Prisma.TransactionClient,
  scope: "AGENT" | "APPLICATION",
  documentId: string,
  fileUrl: string | null,
) {
  if (!ocrEnabled() || !fileUrl?.startsWith("/api/secure-files/")) return;
  await tx.documentAssessment.createMany({ data: [{ scope, documentId, fileUrl }], skipDuplicates: true });
}
