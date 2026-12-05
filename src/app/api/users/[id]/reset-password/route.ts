import { allowAuthAttempt } from "@/lib/authThrottle";
import { NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { sendEmail } from "@/lib/email/smtp";
import { notifyAdminOnEvent } from "@/lib/services/adminNotificationService";

const bodySchema = z.object({ action: z.literal("SEND_LINK") });

function getAppBaseUrl(): string {
  const url = process.env.NEXTAUTH_URL || process.env.APP_URL || "https://portal.ggbaglobal.com";
  return url.replace(/\/+$/, "");
}

export async function POST(req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const adminRole = getSessionRole(session);
  if (adminRole !== "ADMIN") {
    return jsonError(403, "Only administrators can reset user passwords", "FORBIDDEN");
  }

  const userId = ctx.params.id;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      agent: {
        select: {
          id: true,
          companyName: true,
        },
      },
    },
  });

  if (!user || user.role !== "AGENT") {
    return jsonError(404, "User not found", "USER_NOT_FOUND");
  }

  const raw = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message || "Invalid request payload", "VALIDATION_ERROR");
  }

  const data = parsed.data;
  const agentName = `${user.firstName} ${user.lastName}`.trim();
  const agencyName = user.agent?.companyName || "GGBA Registered Agency";
  const baseUrl = getAppBaseUrl();

  // Mode 1: Send Password Reset Link via Email
  if (data.action === "SEND_LINK") {
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    if (!(await allowAuthAttempt("password-reset", user.id, 1, 60_000))) {
      return jsonError(429, "Wait before sending another reset link.", "RATE_LIMIT");
    }
    const identifier = `reset:${user.email}`;
    await prisma.$transaction([
      prisma.verificationToken.deleteMany({ where: { identifier } }),
      prisma.verificationToken.create({ data: { identifier, token: tokenHash, expires } }),
    ]);

    const resetUrl = `${baseUrl}/auth/reset-password?token=${rawToken}&email=${encodeURIComponent(user.email)}`;

    // Dispatch branded email to Agent
    try {
      await sendEmail({
        to: user.email,
        subject: "[GGBA Global] Password Reset Request for Your Agent Account",
        html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1F2937;">
  <table width="100%" cellspacing="0" cellpadding="0" style="background-color: #F8FAFC; padding: 36px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width: 580px; background-color: #FFFFFF; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 16px rgba(0,0,0,0.06); border: 1px solid #E5E7EB;">
          <tr>
            <td style="background-color: #0F1B2D; padding: 24px 30px; text-align: left;">
              <div style="font-size: 20px; font-weight: 800; color: #FFFFFF;">
                GGBA <span style="color: #C6A96A; font-weight: 400;">GLOBAL</span>
              </div>
              <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #94A3B8; margin-top: 3px;">
                Agent Security Center
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding: 30px;">
              <h2 style="font-size: 20px; font-weight: 700; color: #111827; margin: 0 0 14px 0;">
                Password Reset Request
              </h2>
              <p style="font-size: 15px; line-height: 1.6; color: #4B5563; margin: 0 0 20px 0;">
                Hello <strong>${agentName}</strong>,
              </p>
              <p style="font-size: 14px; line-height: 1.6; color: #4B5563; margin: 0 0 24px 0;">
                An administrator has initiated a password reset for your GGBA Agent account (${agencyName}). Click the secure button below to choose your new password:
              </p>
              <div style="text-align: center; margin: 28px 0;">
                <a href="${resetUrl}" style="background-color: #0F1B2D; color: #FFFFFF; font-size: 14px; font-weight: 700; text-decoration: none; padding: 14px 32px; border-radius: 8px; display: inline-block; border: 1px solid #C6A96A; box-shadow: 0 2px 8px rgba(15,27,45,0.2);">
                  Reset Your Password →
                </a>
              </div>
              <p style="font-size: 12px; line-height: 1.6; color: #6B7280; margin: 24px 0 0 0;">
                🔒 This reset link is valid for <strong>24 hours</strong>. If you did not request this, please contact support immediately at <a href="mailto:support@ggbaglobal.com" style="color: #0F1B2D; font-weight: 600;">support@ggbaglobal.com</a>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color: #F9FAFB; padding: 16px 30px; border-top: 1px solid #E5E7EB; text-align: left; font-size: 11px; color: #9CA3AF;">
              © ${new Date().getFullYear()} Golden Gate Business Association (GGBA). All rights reserved.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
        `.trim(),
        text: `Hello ${agentName},\n\nAn administrator has initiated a password reset for your GGBA Agent account.\n\nReset your password here:\n${resetUrl}\n\nThis link is valid for 24 hours.`,
      });
    } catch (err) {
      console.error("Failed to send reset password email to agent:", err);
      return jsonError(500, "Failed to send reset link email to agent", "EMAIL_SEND_FAILED");
    }

    // Also notify admin center
    notifyAdminOnEvent({
      eventType: "AGENT_REGISTERED",
      title: `Password Reset Link Sent: ${agentName}`,
      body: `Admin dispatched a password reset link to ${agentName} (${user.email}).`,
      actionUrl: "/portal/admin/users",
      actionText: "View User Profile →",
      metadata: {
        agentName,
        email: user.email,
        agency: agencyName,
        resetMethod: "EMAIL_LINK",
      },
    }).catch((err) => console.error("Admin notification error on reset link:", err));

    return NextResponse.json({
      success: true,
      message: `Password reset link sent to ${user.email}`,
    });
  }

  return jsonError(400, "Invalid action", "INVALID_ACTION");
}
