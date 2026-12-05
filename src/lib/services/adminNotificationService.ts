import { NotificationType, PrismaClient, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isProductionEmailEnabled, sendEmail } from "@/lib/email/smtp";

export type AdminEventType =
  | "AGENT_REGISTERED"
  | "APPLICATION_CREATED"
  | "DOCUMENT_UPLOADED"
  | "FORM_SUBMITTED"
  | "PAYMENT_RECEIVED"
  | "NEW_MESSAGE"
  | "STATUS_CHANGED"
  | "APPOINTMENT_SCHEDULED";

export interface NotifyAdminPayload {
  eventType: AdminEventType;
  title: string;
  body: string;
  applicationId?: string;
  attachments?: Parameters<typeof sendEmail>[0]["attachments"];
  skipInApp?: boolean;
  metadata?: Record<string, string | number | boolean | null | undefined>;
  actionUrl?: string;
  actionText?: string;
}

export function getAdminRecipientEmails(): string[] {
  const recipients = (process.env.ADMIN_NOTIFY_EMAIL ?? "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
  // On production server, include support@ggbaglobal.com.
  // On local/dev environment, do not send to support@ggbaglobal.com.
  if (isProductionEmailEnabled()) {
    recipients.push(process.env.APPLICATION_SUPPORT_EMAIL?.trim().toLowerCase() || "support@ggbaglobal.com");
  }
  return [...new Set(recipients)];
}

const EVENT_BADGES: Record<AdminEventType, { label: string; color: string; bg: string }> = {
  AGENT_REGISTERED: { label: "NEW AGENT REGISTRATION", color: "#B8860B", bg: "#FEF9C3" },
  APPLICATION_CREATED: { label: "NEW APPLICATION CREATED", color: "#1E40AF", bg: "#DBEAFE" },
  DOCUMENT_UPLOADED: { label: "DOCUMENT UPLOADED", color: "#4338CA", bg: "#E0E7FF" },
  FORM_SUBMITTED: { label: "APPLICATION FORM SUBMITTED", color: "#166534", bg: "#DCFCE7" },
  PAYMENT_RECEIVED: { label: "PAYMENT RECEIVED", color: "#065F46", bg: "#D1FAE5" },
  NEW_MESSAGE: { label: "NEW APPLICATION MESSAGE", color: "#7C2D12", bg: "#FFEDD5" },
  STATUS_CHANGED: { label: "STATUS CHANGED", color: "#4C1D95", bg: "#EDE9FE" },
  APPOINTMENT_SCHEDULED: { label: "APPOINTMENT SCHEDULED", color: "#0E7490", bg: "#CFFAFE" },
};

function generateEmailHtml(payload: NotifyAdminPayload): string {
  const badge = EVENT_BADGES[payload.eventType] || {
    label: "SYSTEM ALERT",
    color: "#374151",
    bg: "#F3F4F6",
  };

  const appBaseUrl =
    process.env.NEXTAUTH_URL ||
    process.env.APP_URL ||
    "https://portal.ggbaglobal.com";

  const fullActionUrl = payload.actionUrl
    ? payload.actionUrl.startsWith("http")
      ? payload.actionUrl
      : `${appBaseUrl}${payload.actionUrl}`
    : `${appBaseUrl}/portal/admin/dashboard`;

  const metaRows = payload.metadata
    ? Object.entries(payload.metadata)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(
          ([key, value]) => `
          <tr>
            <td style="padding: 9px 12px; font-weight: 600; color: #4B5563; border-bottom: 1px solid #F3F4F6; text-transform: capitalize; width: 35%;">
              ${key.replace(/([A-Z])/g, " $1").trim()}
            </td>
            <td style="padding: 9px 12px; color: #111827; font-weight: 500; border-bottom: 1px solid #F3F4F6;">
              ${String(value)}
            </td>
          </tr>`
        )
        .join("")
    : "";

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${payload.title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1F2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F8FAFC; padding: 40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 600px; background-color: #FFFFFF; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 16px rgba(0,0,0,0.06); border: 1px solid #E5E7EB;">
          <!-- Top Header -->
          <tr>
            <td style="background-color: #0F1B2D; padding: 26px 32px; text-align: left;">
              <div style="font-size: 20px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.5px;">
                GGBA <span style="color: #C6A96A; font-weight: 400;">GLOBAL</span>
              </div>
              <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #94A3B8; margin-top: 4px;">
                Admin Notification Center
              </div>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 32px;">
              <!-- Event Pill Badge -->
              <div style="display: inline-block; padding: 6px 14px; border-radius: 20px; font-size: 11px; font-weight: 700; letter-spacing: 0.8px; text-transform: uppercase; background-color: ${badge.bg}; color: ${badge.color}; margin-bottom: 18px;">
                ${badge.label}
              </div>

              <!-- Title -->
              <h1 style="font-size: 22px; font-weight: 700; color: #111827; margin: 0 0 12px 0; line-height: 1.3;">
                ${payload.title}
              </h1>

              <!-- Message Body -->
              <p style="font-size: 15px; line-height: 1.6; color: #4B5563; margin: 0 0 24px 0;">
                ${payload.body}
              </p>

              ${
                metaRows
                  ? `
              <!-- Key Metadata Table -->
              <div style="margin-bottom: 28px; border: 1px solid #E5E7EB; border-radius: 8px; overflow: hidden;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size: 13px; border-collapse: collapse;">
                  <tbody>
                    ${metaRows}
                    <tr>
                      <td style="padding: 9px 12px; font-weight: 600; color: #4B5563; text-transform: capitalize; width: 35%;">
                        Timestamp
                      </td>
                      <td style="padding: 9px 12px; color: #111827; font-weight: 500;">
                        ${new Date().toUTCString()}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              `
                  : ""
              }

              <!-- Action CTA Button -->
              <div style="text-align: left; margin: 28px 0 16px 0;">
                <a href="${fullActionUrl}" style="background-color: #0F1B2D; color: #FFFFFF; font-size: 14px; font-weight: 600; text-decoration: none; padding: 13px 26px; border-radius: 8px; display: inline-block; box-shadow: 0 2px 6px rgba(15,27,45,0.2);">
                  ${payload.actionText || "Review in Admin Portal →"}
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #F9FAFB; padding: 20px 32px; border-top: 1px solid #E5E7EB; text-align: left;">
              <p style="font-size: 12px; line-height: 1.5; color: #6B7280; margin: 0;">
                This urgent administrative alert was dispatched automatically to 
                <strong>jaspreet98cheema@gmail.com</strong> and <strong>support@ggbaglobal.com</strong>.
              </p>
              <p style="font-size: 11px; color: #9CA3AF; margin: 6px 0 0 0;">
                © ${new Date().getFullYear()} Golden Gate Business Association (GGBA). All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Dispatches an email to Admin recipients (jaspreet98cheema@gmail.com and support@ggbaglobal.com)
 * and records an in-database Notification for all ADMIN users.
 * Runs non-blocking with error catching to never interrupt user-facing operations.
 */
export async function notifyAdminOnEvent(payload: NotifyAdminPayload): Promise<void> {
  try {
    // 1. In-App Database Notifications for all ADMIN users
    const admins = await prisma.user.findMany({
      where: { role: UserRole.ADMIN },
      select: { id: true },
    });

    if (!payload.skipInApp && admins.length > 0) {
      let notifType: NotificationType = NotificationType.SYSTEM;
      if (payload.eventType === "FORM_SUBMITTED" || payload.eventType === "APPLICATION_CREATED") {
        notifType = NotificationType.APPLICATION_SUBMITTED;
      } else if (payload.eventType === "NEW_MESSAGE") {
        notifType = NotificationType.NEW_MESSAGE;
      } else if (payload.eventType === "STATUS_CHANGED") {
        notifType = NotificationType.APPLICATION_STATUS_CHANGED;
      }

      await prisma.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          type: notifType,
          title: payload.title,
          body: payload.body,
          applicationId: payload.applicationId || null,
          isRead: false,
        })),
      });
    }
  } catch (dbError) {
    console.error("[notifyAdminOnEvent] Failed to create in-db notifications:", dbError);
  }

  // 2. Dispatch Email to Support and Admin
  try {
    const emailHtml = generateEmailHtml(payload);
    const to = getAdminRecipientEmails().join(", ");

    await sendEmail({
      to,
      subject: `[GGBA Admin Alert] ${payload.title}`,
      html: emailHtml,
      attachments: payload.attachments,
      text: `${payload.title}\n\n${payload.body}\n\nTimestamp: ${new Date().toUTCString()}`,
    });
    console.log(`[notifyAdminOnEvent] Email successfully sent to ${to} for ${payload.eventType}`);
  } catch (emailError) {
    console.error("[notifyAdminOnEvent] Failed to send email alert:", emailError);
  }
}
