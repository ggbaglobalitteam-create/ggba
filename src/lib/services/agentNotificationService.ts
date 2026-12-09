import { prisma } from "@/lib/prisma";
import { formatApplicationRef } from "@/lib/displayId";
import { sendEmail } from "@/lib/email/smtp";
import { wrapInGgbaEmailLayout } from "@/lib/email/templateEngine";
import { createNotifications, type NotificationInput } from "@/lib/notifications";
import { sendApplicationAlertWhatsApp } from "@/lib/whatsapp/notifications";

export type AgentApplicationNotificationParams = {
  applicationId: string;
  title: string;
  summary: string;
  notificationType?: NotificationInput["type"];
  portalPath?: string;
  skipInApp?: boolean;
  emailSubject?: string;
  note?: string | null;
};

function getPortalBaseUrl(): string {
  const raw =
    process.env.NEXTAUTH_URL ||
    process.env.APP_URL ||
    "https://portal.ggbaglobal.com";
  return raw.replace(/\/+$/, "");
}

/**
 * Forwards notifications about an application belonging to a specific Agent
 * across all three channels:
 * 1. Agent Portal Notifications tab (`Notification` table)
 * 2. Agent Email (`sendEmail`)
 * 3. Agent WhatsApp (`sendApplicationAlertWhatsApp`)
 *
 * Best-effort across channels so an external mail/WhatsApp failure never blocks API execution.
 */
export async function notifyAgentOnApplicationEvent(
  params: AgentApplicationNotificationParams
): Promise<void> {
  const application = await prisma.application.findUnique({
    where: { id: params.applicationId },
    select: {
      id: true,
      destinationCountry: true,
      purpose: true,
      applicant: {
        select: { firstName: true, lastName: true, email: true },
      },
      agent: {
        select: {
          id: true,
          companyName: true,
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              phone: true,
              suspended: true,
            },
          },
        },
      },
    },
  });

  const agentUser = application?.agent?.user;
  if (!application || !agentUser || agentUser.suspended) return;

  const appRef = formatApplicationRef(application.id);
  const applicantName =
    `${application.applicant?.firstName || ""} ${application.applicant?.lastName || ""}`.trim() ||
    application.applicant?.email ||
    "Applicant";
  const agentGreetingName =
    agentUser.firstName?.trim() ||
    application.agent?.companyName?.trim() ||
    "Partner";
  const portalPath = params.portalPath || `/portal/agent/applicants/${application.id}`;
  const actionUrl = `${getPortalBaseUrl()}${portalPath}`;

  const tasks: Promise<unknown>[] = [];

  // 1. Agent Portal Notifications Tab
  if (!params.skipInApp) {
    tasks.push(
      createNotifications(prisma, [
        {
          userId: agentUser.id,
          type: params.notificationType ?? "SYSTEM",
          title: `${params.title} (${appRef})`,
          body: `${applicantName} · ${application.destinationCountry} (${application.purpose}) — ${params.summary}`,
          applicationId: application.id,
        },
      ]).catch((err) => {
        console.error("[agentNotify] in-app notification failed", {
          applicationId: application.id,
          err,
        });
      })
    );
  }

  // 2. Agent Email
  if (agentUser.email) {
    const subject =
      params.emailSubject ||
      `[GGBA Global] ${params.title} — ${appRef} (${applicantName})`;
    const bodyText = [
      `Dear ${agentGreetingName},`,
      "",
      `There is a new update on one of your agency applications:`,
      `• Application Ref: ${appRef}`,
      `• Applicant: ${applicantName}`,
      `• Destination / Visa: ${application.destinationCountry} (${application.purpose})`,
      `• Update: ${params.summary}`,
      params.note?.trim() ? `• Details: ${params.note.trim()}` : "",
      "",
      "You can view and manage this update directly inside your Agent Portal Notifications tab.",
      "",
      "Warm regards,",
      "GGBA Global Partner Operations",
    ]
      .filter(Boolean)
      .join("\n");

    const html = wrapInGgbaEmailLayout(bodyText, {
      subject,
      actionText: "Open Agent Notifications →",
      actionUrl: `${getPortalBaseUrl()}/portal/agent/notifications`,
    });

    tasks.push(
      sendEmail({
        to: agentUser.email,
        subject,
        text: `${bodyText}\n\nOpen Portal: ${actionUrl}`,
        html,
      }).catch((err) => {
        console.error("[agentNotify] email failed", {
          applicationId: application.id,
          email: agentUser.email,
          err,
        });
      })
    );
  }

  // 3. Agent WhatsApp
  if (agentUser.phone) {
    tasks.push(
      sendApplicationAlertWhatsApp({
        userId: agentUser.id,
        phone: agentUser.phone,
        recipientName: agentGreetingName,
        applicationId: application.id,
        summary: `${params.title}: ${params.summary}`,
        portalPath,
      }).catch((err) => {
        console.error("[agentNotify] WhatsApp failed", {
          applicationId: application.id,
          err,
        });
      })
    );
  }

  await Promise.allSettled(tasks);
}
