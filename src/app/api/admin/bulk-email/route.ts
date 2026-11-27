import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { getSafeDevEmail, isProductionEmailEnabled, sendEmail } from "@/lib/email/smtp";
import { renderTemplate, wrapInGgbaEmailLayout } from "@/lib/email/templateEngine";

const bulkEmailSchema = z.object({
  audience: z.enum(["ALL_USERS", "ALL_AGENTS", "APPROVED_AGENTS", "ALL_APPLICANTS", "CUSTOM"]).default("ALL_USERS"),
  customEmails: z.string().optional().default(""),
  subject: z.string().trim().min(3, "Subject line is required"),
  body: z.string().trim().min(5, "Email body is required"),
  actionText: z.string().trim().optional(),
  actionUrl: z.string().trim().optional(),
  isTest: z.boolean().default(false),
  testEmail: z.string().email().optional(),
});

function getAppBaseUrl(): string {
  const url = process.env.NEXTAUTH_URL || process.env.APP_URL || "https://portal.ggbaglobal.com";
  return url.replace(/\/+$/, "");
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  if (role !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const raw = await req.json().catch(() => null);

  const parsed = bulkEmailSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message || "Invalid payload", "VALIDATION_ERROR");
  }

  const { audience, customEmails, subject, body, actionText, actionUrl, isTest, testEmail } = parsed.data;

  console.log(`[bulk-email] Request received - Audience: ${audience}, isTest: ${isTest}, customEmails: "${customEmails}"`);

  const baseUrl = getAppBaseUrl();
  const envAdminEmail = getSafeDevEmail();

  // Test Email Mode: In local dev, strictly use email from .env (never session.user?.email)
  if (isTest) {
    const targetTestEmail = isProductionEmailEnabled()
      ? testEmail || session?.user?.email || envAdminEmail
      : envAdminEmail;
    const sampleData = {
      name: "Rahul Sharma (Sample Partner)",
      firstName: "Rahul",
      companyName: "Apex Global Immigration Services",
      email: targetTestEmail,
      portalUrl: baseUrl,
      year: String(new Date().getFullYear()),
    };

    const renderedSubject = `[TEST] ${renderTemplate(subject, sampleData)}`;
    const renderedBody = renderTemplate(body, sampleData);
    const renderedActionUrl = actionUrl ? renderTemplate(actionUrl, sampleData) : undefined;

    const emailHtml = wrapInGgbaEmailLayout(renderedBody, {
      subject: renderedSubject,
      actionText,
      actionUrl: renderedActionUrl,
    });

    try {
      await sendEmail({
        to: targetTestEmail,
        subject: renderedSubject,
        html: emailHtml,
        text: renderedBody,
      });

      return NextResponse.json({
        success: true,
        isTest: true,
        sentTo: targetTestEmail,
        message: `Sample test email successfully sent to ${targetTestEmail}`,
      });
    } catch (err) {
      console.error("Test email send failed:", err);
      return jsonError(500, "Failed to dispatch test email", "SEND_FAILED");
    }
  }

  // Live Broadcast Mode: Resolve recipients (STRICTLY EXCLUDING ALL ADMINS)
  type RecipientItem = { email: string; name: string; firstName: string; companyName?: string };
  let recipients: RecipientItem[] = [];

  // Query all administrator emails to guarantee zero admin accounts ever receive bulk broadcast emails
  const adminUsers = await prisma.user.findMany({
    where: { role: "ADMIN" },
    select: { email: true },
  });
  const adminEmailsSet = new Set<string>([
    ...adminUsers.map((a) => a.email.toLowerCase()),
    envAdminEmail.toLowerCase(),
    "support@ggbaglobal.com",
  ]);

  if (audience === "ALL_USERS") {
    // Send to ALL users on the platform (Agents + Applicants) EXCLUDING Admins
    const users = await prisma.user.findMany({
      where: {
        role: { not: "ADMIN" },
        suspended: false,
      },
      select: {
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        agent: { select: { companyName: true } },
      },
    });

    recipients = users
      .filter((u) => !adminEmailsSet.has(u.email.toLowerCase()))
      .map((u) => ({
        email: u.email,
        name: `${u.firstName} ${u.lastName}`.trim(),
        firstName: u.firstName,
        companyName: u.agent?.companyName || (u.role === "AGENT" ? "Partner Agency" : "Applicant"),
      }));
  } else if (audience === "ALL_AGENTS" || audience === "APPROVED_AGENTS") {
    const users = await prisma.user.findMany({
      where: {
        role: "AGENT",
        suspended: false,
        ...(audience === "APPROVED_AGENTS" ? { agent: { status: "APPROVED" } } : {}),
      },
      select: {
        email: true,
        firstName: true,
        lastName: true,
        agent: { select: { companyName: true } },
      },
    });

    recipients = users
      .filter((u) => !adminEmailsSet.has(u.email.toLowerCase()))
      .map((u) => ({
        email: u.email,
        name: `${u.firstName} ${u.lastName}`.trim(),
        firstName: u.firstName,
        companyName: u.agent?.companyName || "GGBA Registered Partner",
      }));
  } else if (audience === "ALL_APPLICANTS") {
    const users = await prisma.user.findMany({
      where: {
        role: "APPLICANT",
        suspended: false,
      },
      select: { email: true, firstName: true, lastName: true },
    });

    recipients = users
      .filter((u) => !adminEmailsSet.has(u.email.toLowerCase()))
      .map((u) => ({
        email: u.email,
        name: `${u.firstName} ${u.lastName}`.trim(),
        firstName: u.firstName,
        companyName: "Applicant",
      }));
  } else if (audience === "CUSTOM") {
    const rawCustom = (customEmails || "").trim();
    if (!rawCustom) {
      return jsonError(400, "Please provide at least one recipient email address for custom audience", "EMPTY_CUSTOM_LIST");
    }

    const emailList = rawCustom
      .split(/[\n,;]+/)
      .map((e) => e.trim())
      .filter((e) => e.length > 3 && e.includes("@") && !adminEmailsSet.has(e.toLowerCase()));

    recipients = emailList.map((email) => {
      const namePart = email.split("@")[0].replace(/[._]/g, " ");
      return {
        email,
        name: namePart.charAt(0).toUpperCase() + namePart.slice(1),
        firstName: namePart,
        companyName: "Partner",
      };
    });
  }

  if (recipients.length === 0) {
    return jsonError(400, "No valid recipients found for the selected audience", "NO_RECIPIENTS");
  }

  // Dispatch emails in controlled batches
  let sentCount = 0;
  let failedCount = 0;

  for (const recipient of recipients) {
    const recipientData = {
      name: recipient.name,
      firstName: recipient.firstName,
      companyName: recipient.companyName || "Partner",
      email: recipient.email,
      portalUrl: baseUrl,
      year: String(new Date().getFullYear()),
    };

    const renderedSubject = renderTemplate(subject, recipientData);
    const renderedBody = renderTemplate(body, recipientData);
    const renderedActionUrl = actionUrl ? renderTemplate(actionUrl, recipientData) : undefined;

    const emailHtml = wrapInGgbaEmailLayout(renderedBody, {
      subject: renderedSubject,
      actionText,
      actionUrl: renderedActionUrl,
    });

    try {
      await sendEmail({
        to: recipient.email,
        subject: renderedSubject,
        html: emailHtml,
        text: renderedBody,
      });
      sentCount++;
    } catch (err) {
      console.error(`Failed to dispatch email to ${recipient.email}:`, err);
      failedCount++;
    }
  }

  // Record Campaign in BulkEmailLog
  try {
    await prisma.bulkEmailLog.create({
      data: {
        subject,
        targetAudience: audience,
        recipientCount: recipients.length,
        sentCount,
        status: failedCount === 0 ? "SENT" : sentCount > 0 ? "PARTIAL" : "FAILED",
        sentByEmail: isProductionEmailEnabled() ? session?.user?.email || envAdminEmail : envAdminEmail,
      },
    });
  } catch (logErr) {
    console.error("Failed to record bulk email log:", logErr);
  }

  return NextResponse.json({
    success: true,
    message: `Broadcast complete: ${sentCount} sent out of ${recipients.length} recipients.`,
    sentCount,
    failedCount,
    totalRecipients: recipients.length,
  });
}
