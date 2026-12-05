import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/smtp";
import { wrapInGgbaEmailLayout } from "@/lib/email/templateEngine";
import { formatApplicationRef } from "@/lib/displayId";
import { queueWhatsAppUpdate } from "./queue";

export async function notifyAssignedAgent(input: {
  event: string;
  key: string;
  applicationId: string;
  actorId: string;
  action: string;
  upload?: boolean;
}) {
  const application = await prisma.application.findUnique({
    where: { id: input.applicationId },
    select: { agent: { select: { user: { select: { id: true, email: true, suspended: true } } } } },
  });
  const user = application?.agent?.user;
  if (!user || user.suspended || user.id === input.actorId) return;

  const path = `/portal/agent/${input.upload ? "upload-documents" : "applicants"}/${encodeURIComponent(input.applicationId)}`;
  const base = process.env.APP_URL ?? process.env.NEXTAUTH_URL;
  const subject = `${input.action} · ${formatApplicationRef(input.applicationId)}`;
  const actionUrl = base ? new URL(path, base).href : undefined;
  const body = "Sign in to the agent portal to review the update.";
  const results = await Promise.allSettled([
    sendEmail({
      to: user.email,
      subject,
      text: actionUrl ? `${body}\n${actionUrl}` : body,
      html: wrapInGgbaEmailLayout(body, { subject, actionText: "Open application", actionUrl }),
    }),
    queueWhatsAppUpdate({ ...input, userId: user.id, path }),
  ]);
  if (results.some((result) => result.status === "rejected")) {
    console.error("Could not dispatch all assigned-agent channels", { event: input.event, applicationId: input.applicationId });
  }
}
