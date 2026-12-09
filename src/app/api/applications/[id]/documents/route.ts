import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { uploadToSupabaseS3 } from "@/lib/storage/supabaseS3";
import { notifyAdminOnEvent } from "@/lib/services/adminNotificationService";
import { notifyAgentOnApplicationEvent } from "@/lib/services/agentNotificationService";

import { awardCleanFileXp } from "@/lib/gamification/partnerWallet";
import { isPartnerApplication } from "@/lib/gamification/tiers";
import { isIdentityDocument } from "@/lib/ocr/identity";
import { queueDocumentAssessment } from "@/lib/ocr/queue";

const metaSchema = z.object({
  documentId: z.string().regex(/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,99}$/),
  name: z.string().trim().min(1).max(150).optional(),
});

export async function POST(req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  const userId = getSessionUserId(session);
  if (!role || !userId) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (role !== "APPLICANT" && role !== "AGENT" && role !== "ADMIN") {
    return jsonError(403, "Forbidden", "FORBIDDEN");
  }

  const id = ctx.params.id;
  const app = await prisma.application.findUnique({ where: { id }, select: { id: true, applicantId: true, agentId: true, destinationCountry: true, purpose: true } });
  if (!app) return jsonError(404, "Not found", "NOT_FOUND");

  if (role === "APPLICANT" && app.applicantId !== userId) return jsonError(403, "Forbidden", "FORBIDDEN");
  if (role === "AGENT") {
    const agent = await prisma.agent.findUnique({ where: { userId }, select: { id: true } });
    if (!agent || app.agentId !== agent.id) return jsonError(403, "Forbidden", "FORBIDDEN");
  }

  const form = await req.formData().catch(() => null);
  if (!form) return jsonError(400, "Invalid form data", "VALIDATION_ERROR");

  const documentId = String(form.get("documentId") || "");
  const name = form.get("name") ? String(form.get("name")) : undefined;
  const file = form.get("file");

  const parsed = metaSchema.safeParse({ documentId, name });
  if (!parsed.success) return jsonError(400, "Invalid form data", "VALIDATION_ERROR");

  if (!(file instanceof File)) return jsonError(400, "Missing file", "VALIDATION_ERROR");
  if (file.size === 0 && app.agentId && isPartnerApplication(app.destinationCountry, app.purpose)) {
    return jsonError(400, "File is empty", "VALIDATION_ERROR");
  }
  if (file.size > 5 * 1024 * 1024) return jsonError(400, "File exceeds 5MB limit", "VALIDATION_ERROR");

  const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/jpg"]);
  if (file.type && !allowedTypes.has(file.type)) {
    return jsonError(400, "Invalid file type", "VALIDATION_ERROR");
  }

  const safeDocId = parsed.data.documentId.replace(/[^\w.\-]+/g, "_");
  const safeName = file.name.replace(/[^\w.\-]+/g, "_");
  const objectPath = `applications/${id}/${safeDocId}/${crypto.randomUUID()}_${safeName}`;

  let fileUrl: string | null = null;
  try {
    const uploaded = await uploadToSupabaseS3({ objectPath, file, private: true });
    fileUrl = uploaded.publicUrl;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown storage error";
    console.error("Document upload failed", { applicationId: id, documentId: parsed.data.documentId, message, error });
    if (message.includes("bucket")) {
      return jsonError(500, message, "STORAGE_BUCKET_NOT_FOUND");
    }
    return jsonError(500, "Failed to upload file", "STORAGE_UPLOAD_FAILED");
  }

  const doc = await prisma.$transaction(async (tx) => {
    const eligible = app.agentId && isPartnerApplication(app.destinationCountry, app.purpose);
    if (eligible) {
      // Serialize checklist evaluation with submission and other uploads on this application.
      await tx.$queryRaw`SELECT id FROM "Application" WHERE id = ${id} FOR NO KEY UPDATE`;
    }
    const updated = await tx.document.upsert({
      where: { applicationId_documentId: { applicationId: id, documentId: parsed.data.documentId } },
      create: {
        applicationId: id,
        documentId: parsed.data.documentId,
        name: parsed.data.name || parsed.data.documentId,
        status: "UPLOADED",
        fileUrl,
      },
      update: {
        name: parsed.data.name || undefined,
        status: "UPLOADED",
        fileUrl,
        verificationNote: null,
      },
    });
    if (eligible) await awardCleanFileXp(tx, id);
    if (isIdentityDocument(updated.documentId, updated.name)) {
      await queueDocumentAssessment(tx, "APPLICATION", updated.id, updated.fileUrl);
    }
    return updated;
  });

  notifyAdminOnEvent({
    eventType: "DOCUMENT_UPLOADED",
    title: `Document Uploaded: ${doc.name}`,
    body: `New file '${file.name}' was uploaded for application #${id.slice(-8)}.`,
    applicationId: id,
    actionUrl: `/portal/admin/applications`,
    actionText: "Review Application Documents →",
    metadata: {
      applicationId: id,
      documentName: doc.name,
      documentId: parsed.data.documentId,
      uploadedFileName: file.name,
      fileSize: `${(file.size / 1024).toFixed(1)} KB`,
    },
  }).catch((err) => console.error("Admin notification error on document upload:", err));

  if (app.agentId) {
    notifyAgentOnApplicationEvent({
      applicationId: id,
      title: `Document Uploaded: ${doc.name}`,
      summary: `File "${file.name}" was uploaded for ${doc.name}.`,
      notificationType: "SYSTEM",
      portalPath: `/portal/agent/upload-documents/${id}`,
    }).catch((err) => console.error("Agent notification error on document upload:", err));
  }

  return NextResponse.json(doc, { status: 201 });
}
