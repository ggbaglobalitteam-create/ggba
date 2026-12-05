import { allowAuthAttempt, hashAuthToken } from "@/lib/authThrottle";
import { queueWhatsAppUpdate } from "@/lib/whatsapp/queue";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { sendVerificationSuccessEmail } from "@/lib/email/authEmails";

const bodySchema = z.object({
  email: z.string().email(),
  otp: z.string().regex(/^\d{6}$/),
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

  const otp = parsed.data.otp;
  const email = parsed.data.email.trim().toLowerCase();

  if (!(await allowAuthAttempt("otp-verify", email, 5, 10 * 60_000))) {
    return jsonError(429, "Too many attempts. Please try again later.", "RATE_LIMIT");
  }
  const identifier = `otp:${email}`;
  const token = hashAuthToken(`${identifier}:${otp}`);
  const autoLoginToken = crypto.randomBytes(32).toString("hex");
  const user = await prisma.$transaction(async (tx) => {
    const account = await tx.user.findUnique({ where: { email }, select: { suspended: true, emailVerified: true } });
    if (!account || account.suspended || account.emailVerified) return null;
    const removed = await tx.verificationToken.deleteMany({
      where: { identifier, token, expires: { gt: new Date() } },
    });
    if (removed.count !== 1) return null;
    const verified = await tx.user.update({
      where: { email }, data: { emailVerified: new Date() },
      select: { id: true, email: true, firstName: true, role: true },
    });
    await tx.verificationToken.create({
      data: { identifier: `login:${email}`, token: hashAuthToken(autoLoginToken), expires: new Date(Date.now() + 5 * 60_000) },
    });
    return verified;
  });
  if (!user) return jsonError(400, "Invalid or expired verification code.", "INVALID_OTP");

  try {
    await sendVerificationSuccessEmail({
      to: user.email,
      firstName: user.firstName,
    });
  } catch (error) {
    console.error("Failed to send verification success email", { email, error });
  }

  if (user.role === "AGENT") await queueWhatsAppUpdate({
    event: "AGENT_KYC_REQUEST", key: user.id, userId: user.id,
    path: "/portal/agent/upload-documents/self",
  }).catch(() => console.error("Could not queue agent onboarding WhatsApp"));

  return NextResponse.json({
    ok: true,
    autoLoginToken,
    email: user.email,
    role: user.role,
  });
}
