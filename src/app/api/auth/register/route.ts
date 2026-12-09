import { allowAuthAttempt, hashAuthToken } from "@/lib/authThrottle";
import { normalizeWhatsAppPhone } from "@/lib/whatsapp/policy";
import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { sendAgentKycUploadEmail, sendVerificationOtpEmail } from "@/lib/email/authEmails";
import { notifyAdminOnEvent } from "@/lib/services/adminNotificationService";
import { sendAgentKycPromptWhatsApp } from "@/lib/whatsapp/notifications";

const EMAIL_EXISTS_MESSAGE =
  "This email address is already in use or registered. Please sign-in with your login credentials. If unable, contact support!";

const bodySchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["applicant", "agent"]).default("applicant"),
  phone: z.string().min(3).optional(),
  whatsappUtility: z.boolean().default(false),
});

function jsonError(status: number, error: string, code?: string) {
  return NextResponse.json({ error, code }, { status });
}

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, "Invalid request body", "VALIDATION_ERROR");
  }

  const { firstName, lastName, password, role, phone } = parsed.data;
  const email = parsed.data.email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return jsonError(409, EMAIL_EXISTS_MESSAGE, "EMAIL_EXISTS");

  const consentPhone = normalizeWhatsAppPhone(phone);
  if (parsed.data.whatsappUtility && !consentPhone) return jsonError(400, "Use a phone number with its country code for WhatsApp.");
  const hashed = await bcrypt.hash(password, 10);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
    data: {
      firstName,
      lastName,
      email,
      phone,
      password: hashed,
      role: role === "agent" ? "AGENT" : "APPLICANT",
      agent:
        role === "agent"
          ? {
              create: {
                status: "PENDING",
              },
            }
          : undefined,
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      role: true,
      emailVerified: true,
      createdAt: true,
    },
      });
    if (parsed.data.whatsappUtility && consentPhone) await tx.whatsAppConsent.create({
      data: { userId: user.id, phone: consentPhone, purpose: "UTILITY", granted: true },
    });
    return user;
  });

  // Generate OTP and store in VerificationToken for 10 minutes.
  // In production you would send this OTP via email/SMS.
  if (!(await allowAuthAttempt("otp-send", email, 3, 10 * 60_000))) return jsonError(429, "Please wait before requesting a new code.");
  const otp = String(randomInt(100000, 1000000));
  const identifierKey = `otp:${email}`;
  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier: identifierKey } }),
    prisma.verificationToken.create({
      data: {
        identifier: identifierKey, token: hashAuthToken(`${identifierKey}:${otp}`),
        expires: new Date(Date.now() + 10 * 60_000),
      },
    }),
  ]);

  try {
    await sendVerificationOtpEmail({
      to: email,
      firstName,
      otp,
      agentOnboarding: role === "agent",
    });
  } catch (error) {
    console.error("Failed to send verification OTP email", { email, error });
    return jsonError(500, "Could not send verification email", "EMAIL_SEND_FAILED");
  }

  if (created.role === "AGENT") {
    // Auto Email + WhatsApp prompting the new Agent to upload KYC documents
    sendAgentKycUploadEmail({
      to: created.email,
      firstName: created.firstName,
    }).catch((err) => console.error("Agent KYC upload email error on register:", err));

    if (created.phone) {
      sendAgentKycPromptWhatsApp({
        userId: created.id,
        firstName: created.firstName,
        phone: created.phone,
      }).catch((err) => console.error("Agent KYC WhatsApp error on register:", err));
    }

    notifyAdminOnEvent({
      eventType: "AGENT_REGISTERED",
      title: `New Agent Registered: ${firstName} ${lastName}`,
      body: `Agent ${firstName} ${lastName} (${email}) has registered on the platform and is pending approval.`,
      actionUrl: "/portal/admin/users",
      actionText: "Review Agent Profile →",
      metadata: {
        agentName: `${firstName} ${lastName}`,
        email: email,
        phone: phone || "Not provided",
        role: "AGENT",
      },
    }).catch((err) => console.error("Admin notification error on agent register:", err));
  }

  return NextResponse.json(
    {
      user: created,
      },
    { status: 201 }
  );
}
