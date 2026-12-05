import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { notifyAdminOnEvent } from "@/lib/services/adminNotificationService";

const confirmSchema = z.object({
  token: z.string().min(1, "Reset token is required"),
  email: z.string().email("Valid email is required"),
  newPassword: z.string().min(6, "Password must be at least 6 characters"),
});

function jsonError(status: number, error: string, code?: string) {
  return NextResponse.json({ error, code }, { status });
}

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const parsed = confirmSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message || "Invalid request payload", "VALIDATION_ERROR");
  }

  const { token: rawToken, email: rawEmail, newPassword } = parsed.data;
  const email = rawEmail.trim().toLowerCase();
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

  // Lookup valid token in VerificationToken table
  const verificationRecord = await prisma.verificationToken.findFirst({
    where: {
      identifier: `reset:${email}`,
      token: tokenHash,
      expires: {
        gt: new Date(),
      },
    },
  });

  if (!verificationRecord) {
    return jsonError(400, "Password reset link is invalid or has expired. Please request a new one from your administrator.", "INVALID_OR_EXPIRED_TOKEN");
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, firstName: true, lastName: true, role: true },
  });

  if (!user) {
    return jsonError(404, "Account not found", "USER_NOT_FOUND");
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);

  const reset = await prisma.$transaction(async (tx) => {
    const consumed = await tx.verificationToken.deleteMany({
      where: { identifier: `reset:${email}`, token: tokenHash, expires: { gt: new Date() } },
    });
    if (consumed.count !== 1) return false;
    await tx.user.update({ where: { id: user.id }, data: { password: hashedPassword } });
    return true;
  });
  if (!reset) return jsonError(400, "Password reset link is invalid or has expired", "INVALID_OR_EXPIRED_TOKEN");

  const userName = `${user.firstName} ${user.lastName}`.trim();

  // Notify Admin system of successful reset
  notifyAdminOnEvent({
    eventType: "AGENT_REGISTERED",
    title: `Password Reset Completed: ${userName}`,
    body: `User ${userName} (${email}) has successfully completed their password reset using a secure link.`,
    actionUrl: "/portal/admin/users",
    actionText: "View User in Portal →",
    metadata: {
      userName,
      email,
      role: user.role,
      resetStatus: "COMPLETED",
    },
  }).catch((err) => console.error("Admin notification error on reset confirmation:", err));

  return NextResponse.json({
    success: true,
    message: "Your password has been successfully reset. You can now log in with your new password.",
  });
}
