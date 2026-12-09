import { sendEmail } from "@/lib/email/smtp";
import { wrapInGgbaEmailLayout } from "@/lib/email/templateEngine";
import { formatApplicationRef } from "@/lib/displayId";
import { pendingWorkAction } from "@/lib/reminders/links";
import {
  missingAgentDocuments,
  missingAgentProfileFields,
  type PendingApplicationSummary,
} from "@/lib/reminders/rules";

function appName() {
  return process.env.APP_NAME || "GGBA Global";
}

function portalUrl(path: string): string {
  const base = (process.env.NEXTAUTH_URL || process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://www.ggbaglobal.com").replace(/\/+$/, "");
  return `${base}${path}`;
}

function greeting(firstName?: string | null): string {
  const name = firstName?.trim();
  return name ? `Dear ${name},` : "Dear Partner,";
}

function signature() {
  return `Warm regards,\nGGBA Global Partner Operations`;
}

async function deliver(params: {
  to: string;
  subject: string;
  body: string;
  actionText: string;
  actionUrl: string;
  links?: { label: string; url: string }[];
}) {
  const html = wrapInGgbaEmailLayout(params.body, {
    subject: params.subject,
    actionText: params.actionText,
    actionUrl: params.actionUrl,
    plainText: true,
    links: params.links,
  });
  const caseLinks = params.links?.map(({ label, url }) => `${label}: ${url}`).join("\n");
  const text = [params.body, caseLinks, `${params.actionText}: ${params.actionUrl}`].filter(Boolean).join("\n\n");
  await sendEmail({ to: params.to, subject: params.subject, html, text });
}

export async function sendKycReminderEmail(params: {
  to: string;
  firstName?: string | null;
  profile: {
    companyName?: string | null;
    address?: string | null;
    businessRegistrationNo?: string | null;
    taxId?: string | null;
  } | null;
  documentTypes: string[];
  emailVerified: boolean;
  path: string;
}) {
  const missingProfile = missingAgentProfileFields(params.profile);
  const missingDocs = missingAgentDocuments(params.documentTypes);
  const outstanding: string[] = [];
  if (!params.emailVerified) outstanding.push("• Verify your email address to finish registration.");

  if (missingProfile.length) {
    outstanding.push(`• Profile details still missing: ${missingProfile.join(", ")}.`);
  }
  if (missingDocs.length) {
    outstanding.push(
      `• Documents still missing: ${missingDocs
        .map((type) => type.replace(/_/g, " ").toLowerCase())
        .join(", ")}.`
    );
  }

  const body = `${greeting(params.firstName)}

Your partner account with ${appName()} is not fully verified yet, so you cannot receive or manage applicant cases in the portal.

To complete your registration:
${outstanding.join("\n")}

Please log in and finish the outstanding steps. Document checks are usually completed within one business day.

${signature()}`;

  await deliver({
    to: params.to,
    subject: `${appName()} — finish your partner verification`,
    body,
    actionText: "Complete verification",
    actionUrl: portalUrl(params.path),
  });
}

export async function sendInactiveReminderEmail(params: {
  to: string;
  firstName?: string | null;
  daysInactive: number;
  neverLoggedIn: boolean;
}) {
  const body = `${greeting(params.firstName)}

${
  params.neverLoggedIn
    ? `We noticed that you have not signed in to your ${appName()} partner portal yet.`
    : `It has been ${params.daysInactive} days since your last sign-in to the ${appName()} partner portal.`
}

Your partner account is active and there may be applicant cases, document requests or messages waiting for you. Signing in keeps your agency dashboard, certificates and marketing material up to date.

If you no longer need your partner account, please reply to this email and our team will help.

${signature()}`;

  await deliver({
    to: params.to,
    subject: `${appName()} — your partner portal is waiting`,
    body,
    actionText: "Open the agent portal",
    actionUrl: portalUrl("/portal/agent/dashboard"),
  });
}

export async function sendPendingWorkReminderEmail(params: {
  to: string;
  firstName?: string | null;
  companyName?: string | null;
  applications: PendingApplicationSummary[];
  totalCount: number;
  shownCount: number;
}) {
  const lines = params.applications.map((app) => {
    const reasons: string[] = [];
    if (app.formNotSubmitted) reasons.push("application form not submitted");
    if (app.actionRequested) reasons.push("action requested by GGBA");
    if (app.missingDocuments > 0) {
      reasons.push(
        `${app.missingDocuments} document${app.missingDocuments === 1 ? "" : "s"} pending`
      );
    }
    return `• ${formatApplicationRef(app.id)} — ${app.destinationCountry} (${app.status.replace(
      /_/g,
      " "
    ).toLowerCase()}) — ${reasons.join(", ")}`;
  });

  const more =
    params.totalCount > params.shownCount
      ? `\n…and ${params.totalCount - params.shownCount} more item${
          params.totalCount - params.shownCount === 1 ? "" : "s"
        } in your portal.`
      : "";

  const body = `${greeting(params.firstName)}

${params.totalCount === 1 ? "One item" : `${params.totalCount} items`} under ${
    params.companyName ? `${params.companyName}` : "your agency"
  } still need${params.totalCount === 1 ? "s" : ""} action before we can proceed:

${lines.join("\n")}${more}

Please review the outstanding items and complete the requested work so processing can continue.

${signature()}`;

  const primary = params.totalCount === 1 && params.applications[0]
    ? pendingWorkAction(params.applications[0])
    : params.applications.every((app) => app.assignmentOnly)
      ? { label: "Open assigned work", path: "/portal/assignments" }
      : { label: "View agent applications", path: "/portal/agent/applicants" };
  await deliver({
    to: params.to,
    subject: `${appName()} — ${params.totalCount} item${
      params.totalCount === 1 ? "" : "s"
    } waiting on you`,
    body,
    actionText: primary.label,
    actionUrl: portalUrl(primary.path),
    links: params.totalCount > 1 ? params.applications.map((app) => {
      const action = pendingWorkAction(app);
      return { label: `${action.label} for ${formatApplicationRef(app.id)}`, url: portalUrl(action.path) };
    }) : undefined,
  });
}
