import { allowAuthAttempt, hashAuthToken } from "@/lib/authThrottle";
import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { sendVerificationOtpEmail } from "@/lib/email/authEmails";

const bodySchema = z.object({
  email: z.string().email(),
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

  const email = parsed.data.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { email: true, firstName: true, emailVerified: true },
  });

  if (!user) return jsonError(404, "Account not found", "NOT_FOUND");
  if (user.emailVerified) return jsonError(400, "Account is already verified", "ALREADY_VERIFIED");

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
      to: user.email,
      firstName: user.firstName,
      otp,
    });
  } catch (error) {
    console.error("Failed to resend verification OTP email", { email, error });
    return jsonError(500, "Could not send verification email", "EMAIL_SEND_FAILED");
  }

  return NextResponse.json({
    ok: true,
  });
}
