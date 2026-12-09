import { applicationProgress } from "@/lib/analytics/agentFunnel";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";

const SUBMITTED_AT_KEY = "__submittedAt";

const bodySchema = z.object({
  currentStep: z.number().int().min(0).max(50),
  stepData: z.record(z.string(), z.unknown()),
});

export async function PATCH(req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  const userId = getSessionUserId(session);
  if (!userId || (role !== "APPLICANT" && role !== "AGENT")) return jsonError(403, "Forbidden", "FORBIDDEN");

  const raw = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return jsonError(400, "Invalid request body", "VALIDATION_ERROR");

  const { currentStep, stepData } = parsed.data;
  const id = ctx.params.id;

  const safeData = Object.fromEntries(
    Object.entries(stepData).filter(
      ([key]) => !key.startsWith("__") && key !== "currentStep" && key !== "prefilledFields"
    )
  );

  let merged: Record<string, unknown> = {};
  let applicantId = "";
  let saved = false;

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await prisma.application.findUnique({
      where: { id },
      select: { id: true, applicantId: true, agentId: true, formData: true, updatedAt: true },
    });
    if (!existing) return jsonError(404, "Not found", "NOT_FOUND");
    if (role === "APPLICANT" && existing.applicantId !== userId) return jsonError(403, "Forbidden", "FORBIDDEN");
    if (role === "AGENT") {
      const agent = await prisma.agent.findUnique({ where: { userId }, select: { id: true } });
      if (!agent || existing.agentId !== agent.id) return jsonError(403, "Forbidden", "FORBIDDEN");
    }

    const existingData =
      existing.formData && typeof existing.formData === "object"
        ? (existing.formData as Record<string, unknown>)
        : {};
    if (typeof existingData[SUBMITTED_AT_KEY] === "string") {
      return jsonError(409, "Submitted applications cannot be edited", "FORM_LOCKED");
    }

    merged = {
      ...existingData,
      ...safeData,
      currentStep,
      __furthestStep: Math.max(currentStep, applicationProgress(existingData).step),
    };
    applicantId = existing.applicantId;

    const result = await prisma.application.updateMany({
      where: { id, updatedAt: existing.updatedAt },
      data: { formData: merged as Prisma.InputJsonValue },
    });
    if (result.count > 0) {
      saved = true;
      break;
    }
  }

  if (!saved) {
    return jsonError(409, "The application changed. Reload and try again.", "STALE_APPLICATION");
  }

  // Agent flow keeps applicant as a placeholder user initially; sync profile fields as they are entered.
  if (role === "AGENT") {
    const firstNameRaw = merged["firstName"];
    const lastNameRaw = merged["lastName"];
    const emailRaw = merged["email"];
    const phoneRaw = merged["phone"];

    const firstName = typeof firstNameRaw === "string" ? firstNameRaw.trim() : "";
    const lastName = typeof lastNameRaw === "string" ? lastNameRaw.trim() : "";
    const email = typeof emailRaw === "string" ? emailRaw.trim().toLowerCase() : "";
    const phone = typeof phoneRaw === "string" ? phoneRaw.trim() : "";

    const applicantUpdate: { firstName?: string; lastName?: string; email?: string; phone?: string | null } = {};
    if (firstName) applicantUpdate.firstName = firstName;
    if (lastName) applicantUpdate.lastName = lastName;
    if (email) applicantUpdate.email = email;
    if (phone) applicantUpdate.phone = phone;

    if (Object.keys(applicantUpdate).length > 0) {
      try {
        await prisma.user.updateMany({
          where: { id: applicantId, emailVerified: null, password: null },
          data: applicantUpdate,
        });
      } catch (error) {
        // Duplicate email should not block form progress for agents.
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
          throw error;
        }
        if (applicantUpdate.email) {
          const withoutEmail = { ...applicantUpdate };
          delete withoutEmail.email;
          if (Object.keys(withoutEmail).length > 0) {
            await prisma.user.updateMany({
              where: { id: applicantId, emailVerified: null, password: null },
              data: withoutEmail,
            });
          }
        }
      }
    }
  }

  return NextResponse.json(await prisma.application.findUniqueOrThrow({ where: { id } }));
}
