import { allowAuthAttempt, hashAuthToken } from "@/lib/authThrottle";
import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { sendVerificationOtpEmail } from "@/lib/email/authEmails";

const bodySchema = z.object({
  identifier: z.string().min(3),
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

  const identifier = parsed.data.identifier.trim();
  const isEmail = identifier.includes("@");
  const normalizedEmail = identifier.toLowerCase();

  const user = isEmail
    ? await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { email: true, firstName: true, role: true, emailVerified: true, suspended: true },
      })
    : await prisma.user.findFirst({
        where: { phone: identifier },
        select: { email: true, firstName: true, role: true, emailVerified: true, suspended: true },
      });

  if (!user || user.suspended) {
    return NextResponse.json({ requiresVerification: false });
  }

  if (user.emailVerified || user.role === "ADMIN") {
    return NextResponse.json({ requiresVerification: false });
  }

  if (!(await allowAuthAttempt("otp-send", user.email, 3, 10 * 60_000))) return jsonError(429, "Please wait before requesting a new code.");
  const otp = String(randomInt(100000, 1000000));
  const identifierKey = `otp:${user.email}`;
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
    console.error("Failed to send pre-login verification OTP email", { identifier, email: user.email, error });
    return jsonError(500, "Could not send verification email", "EMAIL_SEND_FAILED");
  }

  return NextResponse.json({
    requiresVerification: true,
    email: user.email,
    role: String(user.role || "").toLowerCase(),
  });
}
