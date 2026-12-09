import { DEFAULT_CONFIG, VISA_CONFIGS } from "@/lib/visaConfig";
import { normalizeVisaConfig } from "@/lib/visaConfigSchema";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { getVisaConfigKey } from "@/lib/visaConfig";
import { uploadToSupabaseS3 } from "@/lib/storage/supabaseS3";
import { createApplicationPdf } from "@/lib/pdf/applicationPdf";
import { createNotifications, listAdminUserIds } from "@/lib/notifications";
import { notifyAdminOnEvent } from "@/lib/services/adminNotificationService";
import { notifyAgentOnApplicationEvent } from "@/lib/services/agentNotificationService";

import { awardCleanFileXp, couponDiscount, reserveCoupon } from "@/lib/gamification/partnerWallet";
import { isPartnerApplication } from "@/lib/gamification/tiers";

import { applicationProgress } from "@/lib/analytics/agentFunnel";
import { agentCancellationEvent } from "@/lib/analytics/agentFunnelEvents";

const SUBMITTED_AT_KEY = "__submittedAt";

const patchSchema = z.object({
  action: z.enum(["SUBMIT"]).optional(),
  purpose: z.string().trim().min(1).optional(),
  destinationCountry: z.string().trim().min(1).optional(),
  configKey: z.string().trim().min(1).optional(),
  resetForm: z.boolean().optional(),
});

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function isSubmitted(formData: unknown): boolean {
  const data = asRecord(formData);
  return typeof data[SUBMITTED_AT_KEY] === "string";
}

function cleanFileName(value: string) {
  return value.replace(/[^\w.\-]+/g, "_");
}

export async function GET(_req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  const userId = getSessionUserId(session);
  if (!role || !userId) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const id = ctx.params.id;

  const app = await prisma.application.findUnique({
    where: { id },
    include: {
      documents: true,
      payments: true,
      appointments: { orderBy: { createdAt: "desc" } },
      messages: { orderBy: { createdAt: "asc" } },
      statusHistory: { orderBy: { createdAt: "asc" } },
      applicant: { select: { id: true, email: true, firstName: true, lastName: true, phone: true } },
      agent: { include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } } },
    },
  });

  if (!app) return jsonError(404, "Not found", "NOT_FOUND");

  if (role === "APPLICANT" && app.applicantId !== userId) return jsonError(403, "Forbidden", "FORBIDDEN");
  if (role === "AGENT") {
    const agent = await prisma.agent.findUnique({ where: { userId }, select: { id: true } });
    if (!agent || app.agentId !== agent.id) return jsonError(403, "Forbidden", "FORBIDDEN");
  }

  const partnerCoupon = role === "AGENT" && app.partnerCouponAt &&
    !app.payments.some((payment) => payment.partnerCouponApplicationId === app.id)
    ? { eurDiscount: couponDiscount("EUR") }
    : null;
  return NextResponse.json({ ...app, partnerCoupon });
}

export async function PATCH(req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  const userId = getSessionUserId(session);
  if (!role || !userId) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (role !== "APPLICANT" && role !== "AGENT") return jsonError(403, "Forbidden", "FORBIDDEN");

  const raw = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) return jsonError(400, "Invalid request body", "VALIDATION_ERROR");

  const id = ctx.params.id;
  const existing = await prisma.application.findUnique({
    where: { id },
    select: {
      id: true,
      applicantId: true,
      agentId: true,
      formData: true,
      status: true,
      purpose: true,
      destinationCountry: true,
      visaConfigKey: true,
      updatedAt: true,
      agent: { select: { companyName: true } },
    },
  });
  if (!existing) return jsonError(404, "Not found", "NOT_FOUND");

  if (role === "APPLICANT" && existing.applicantId !== userId) return jsonError(403, "Forbidden", "FORBIDDEN");
  if (role === "AGENT") {
    const agent = await prisma.agent.findUnique({ where: { userId }, select: { id: true } });
    if (!agent || existing.agentId !== agent.id) return jsonError(403, "Forbidden", "FORBIDDEN");
  }

  const currentFormData = asRecord(existing.formData);
  const alreadySubmitted = isSubmitted(existing.formData);

  if (parsed.data.action === "SUBMIT") {
    if (alreadySubmitted) return NextResponse.json(existing);

    const submittedAt = new Date().toISOString();
    const nextFormData = { ...currentFormData, [SUBMITTED_AT_KEY]: submittedAt } as Prisma.InputJsonValue;
    const note =
      role === "AGENT"
        ? "Application submitted by agent."
        : "Application submitted by applicant.";

    const override = await prisma.visaConfigOverride.findFirst({
      where: { configKey: existing.visaConfigKey, status: "PUBLISHED" },
    });
    const config = normalizeVisaConfig(override?.config ?? VISA_CONFIGS[existing.visaConfigKey] ?? DEFAULT_CONFIG);
    const pdfBuffer = await createApplicationPdf({
      steps: config.steps,
      submittedByAgent: role === "AGENT",
      agency: existing.agent?.companyName,
      applicationId: existing.id,
      purpose: existing.purpose,
      destinationCountry: existing.destinationCountry,
      submittedAtIso: submittedAt,
      formData: nextFormData,
    });
    const safeFileName = cleanFileName(`application_${existing.id}_submitted_form.pdf`);
    const objectPath = `applications/${existing.id}/submitted-form/${Date.now()}_${safeFileName}`;
    const generatedPdfBytes = new Uint8Array(pdfBuffer);
    const generatedPdfFile = new File([generatedPdfBytes], safeFileName, { type: "application/pdf" });

    let uploadedPdfUrl: string | null = null;
    try {
      const uploaded = await uploadToSupabaseS3({
        objectPath,
        private: true,
        file: generatedPdfFile,
      });
      uploadedPdfUrl = uploaded.publicUrl;
    } catch (error) {
      console.error("Submitted form PDF upload failed", { applicationId: existing.id, error });
      return jsonError(503, "Could not save the application PDF. Try submitting again.", "PDF_STORAGE_FAILED");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const claimed = await tx.application.updateMany({
        where: { id: existing.id, updatedAt: existing.updatedAt },
        data: { formData: nextFormData },
      });
      if (!claimed.count) return null;
      if (existing.agentId && isPartnerApplication(existing.destinationCountry, existing.purpose)) {
        if (existing.status !== "REJECTED" && config.flow?.requiresPayment) {
          await reserveCoupon(tx, existing.agentId, existing.id);
        }
        await awardCleanFileXp(tx, existing.id);
      }
      const app = await tx.application.findUniqueOrThrow({ where: { id: existing.id } });
      await tx.statusHistory.create({
        data: {
          applicationId: existing.id,
          status: existing.status,
          note,
          changedByUserId: userId,
          notifiedApplicant: false,
        },
      });

      await tx.document.upsert({
        where: {
          applicationId_documentId: {
            applicationId: existing.id,
            documentId: "submitted-form-pdf",
          },
        },
        update: {
          name: "Submitted Application Form (PDF)",
          status: "VERIFIED",
          fileUrl: uploadedPdfUrl,
          verificationNote: uploadedPdfUrl
            ? "Auto-generated at submission time."
            : "Submission completed, but PDF upload failed during generation.",
        },
        create: {
          applicationId: existing.id,
          documentId: "submitted-form-pdf",
          name: "Submitted Application Form (PDF)",
          status: "VERIFIED",
          fileUrl: uploadedPdfUrl,
          verificationNote: uploadedPdfUrl
            ? "Auto-generated at submission time."
            : "Submission completed, but PDF upload failed during generation.",
        },
      });

      const adminUserIds = await listAdminUserIds(tx);
      const recipients = new Set<string>(adminUserIds);
      if (existing.agentId) {
        const agent = await tx.agent.findUnique({
          where: { id: existing.agentId },
          select: { userId: true },
        });
        if (agent?.userId) recipients.add(agent.userId);
      }
      recipients.delete(userId);
      await createNotifications(
        tx,
        Array.from(recipients).map((recipientId) => ({
          userId: recipientId,
          type: "APPLICATION_SUBMITTED",
          title: "New application submitted",
          body: `${existing.purpose} visa for ${existing.destinationCountry} is ready for review.`,
          applicationId: existing.id,
        }))
      );

      return app;
    });

    if (!updated) return jsonError(409, "The application changed during submission. Reload and try again.", "STALE_APPLICATION");

    await notifyAdminOnEvent({
      eventType: "FORM_SUBMITTED",
      skipInApp: true,
      attachments: [{ filename: safeFileName, content: pdfBuffer, contentType: "application/pdf" }],
      title: `Application Form Submitted: #${existing.id.slice(-8)}`,
      body: `Visa application form for ${existing.destinationCountry} (${existing.purpose}) was submitted and is ready for review.`,
      applicationId: existing.id,
      actionUrl: `/portal/admin/applications`,
      actionText: "Review Submitted Application →",
      metadata: {
        applicationId: existing.id,
        country: existing.destinationCountry,
        purpose: existing.purpose,
        submittedBy: role,
        hasPdfGenerated: Boolean(uploadedPdfUrl),
      },
    }).catch((err) => console.error("Admin notification error on application submit:", err));

    if (existing.agentId) {
      notifyAgentOnApplicationEvent({
        applicationId: existing.id,
        title: "Application Form Submitted",
        summary: `${existing.purpose} visa for ${existing.destinationCountry} was submitted and forwarded for review.`,
        notificationType: "APPLICATION_SUBMITTED",
        skipInApp: role !== "AGENT",
        portalPath: `/portal/agent/applicants/${existing.id}`,
      }).catch((err) => console.error("Agent notification error on application submit:", err));
    }

    return NextResponse.json(updated);
  }

  const hasGatewayUpdate =
    parsed.data.purpose !== undefined ||
    parsed.data.destinationCountry !== undefined ||
    parsed.data.configKey !== undefined ||
    parsed.data.resetForm !== undefined;

  if (!hasGatewayUpdate) {
    return jsonError(400, "No updates provided", "VALIDATION_ERROR");
  }

  if (alreadySubmitted) {
    return jsonError(409, "Submitted applications cannot be edited", "FORM_LOCKED");
  }

  const finalPurpose = parsed.data.purpose?.trim() ?? existing.purpose;
  const finalCountry = parsed.data.destinationCountry?.trim() ?? existing.destinationCountry;
  const finalConfigKey =
    parsed.data.configKey?.trim() || getVisaConfigKey(finalPurpose, finalCountry);

  const updated = await prisma.application.update({
    where: { id: existing.id },
    data: {
      purpose: finalPurpose,
      destinationCountry: finalCountry,
      visaConfigKey: finalConfigKey,
      ...(parsed.data.resetForm ? { formData: {} as Prisma.InputJsonValue } : {}),
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(_req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  const userId = getSessionUserId(session);
  if (!role || !userId) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (role !== "APPLICANT" && role !== "AGENT" && role !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const id = ctx.params.id;
  const existing = await prisma.application.findUnique({
    where: { id },
    select: {
      id: true,
      applicantId: true,
      agentId: true,
      formData: true,
      status: true,
    },
  });
  if (!existing) return jsonError(404, "Not found", "NOT_FOUND");

  if (role === "APPLICANT" && existing.applicantId !== userId) return jsonError(403, "Forbidden", "FORBIDDEN");
  if (role === "AGENT") {
    const agent = await prisma.agent.findUnique({ where: { userId }, select: { id: true } });
    if (!agent || existing.agentId !== agent.id) return jsonError(403, "Forbidden", "FORBIDDEN");
  }

  if (isSubmitted(existing.formData)) {
    if (role !== "ADMIN") {
      return jsonError(409, "Submitted applications cannot be cancelled", "CANCEL_LOCKED");
    }
    if (existing.status !== "REJECTED") {
      return jsonError(
        409,
        "Only discarded/rejected submitted applications can be removed by admin",
        "APPLICATION_IN_USE"
      );
    }
  }

  if (role === "AGENT") {
    const cancelled = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Application" WHERE id = ${id} FOR UPDATE`;
      const current = await tx.application.findUnique({
        where: { id, agentId: existing.agentId },
        select: { formData: true, visaConfigKey: true },
      });
      if (!current || isSubmitted(current.formData)) return false;
      await tx.application.delete({ where: { id } });
      await tx.analyticsEvent.create({
        data: {
          name: agentCancellationEvent, userId, sessionId: id,
          properties: { visaConfigKey: current.visaConfigKey, step: applicationProgress(current.formData).step },
        },
      });
      return true;
    });
    if (!cancelled) return jsonError(409, "The application is no longer an editable draft.", "FORM_LOCKED");
  } else {
    await prisma.application.delete({ where: { id: existing.id } });
  }
  return NextResponse.json({ success: true });
}
