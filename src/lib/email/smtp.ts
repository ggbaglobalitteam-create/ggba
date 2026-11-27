import nodemailer from "nodemailer";

type MailPayload = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  attachments?: Array<{
    filename: string;
    content: Buffer;
    contentType?: string;
  }>;
};

let transporter: { sendMail: (payload: unknown) => Promise<unknown> } | null = null;

function required(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required email env var: ${name}`);
  }
  return value.trim();
}

function getTransporter() {
  if (transporter) return transporter;

  const host = required("SMTP_HOST");
  const port = Number(required("SMTP_PORT"));
  const user = required("SMTP_USER");
  const pass = required("SMTP_PASS");

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return transporter!;
}

const PROD_SUPPORT_EMAIL = "support@ggbaglobal.com";

export function getSafeDevEmail(): string {
  return process.env.ADMIN_NOTIFY_EMAIL || process.env.SMTP_USER ;
}

export function isProductionEmailEnabled(): boolean {
  if (process.env.ENABLE_PRODUCTION_SUPPORT_EMAIL === "false") {
    return false;
  }
  return process.env.NODE_ENV === "production" || process.env.ENABLE_PRODUCTION_SUPPORT_EMAIL === "true";
}

/**
 * Ensures support@ggbaglobal.com is NEVER contacted on local/dev environments,
 * while preserving it completely for the production server.
 */
function sanitizeAddressForEnvironment(address: string | undefined): string {
  const safeDev = getSafeDevEmail();

  if (!address || !address.trim()) {
    return isProductionEmailEnabled() ? PROD_SUPPORT_EMAIL : safeDev;
  }

  if (isProductionEmailEnabled()) {
    return address.trim();
  }

  // Local/Development Environment:
  // Remove or replace any instance of support@ggbaglobal.com
  const parts = address
    .split(",")
    .map((e) => e.trim())
    .filter((e) => e.toLowerCase() !== PROD_SUPPORT_EMAIL.toLowerCase());

  if (parts.length === 0) {
    return safeDev;
  }

  return parts.join(", ");
}

export async function sendEmail(payload: MailPayload) {
  const supportEmail = PROD_SUPPORT_EMAIL;
  const rawFrom = process.env.EMAIL_FROM || supportEmail;
  const rawReplyTo = payload.replyTo || process.env.EMAIL_REPLY_TO || supportEmail;

  // Apply environment safety filter across to, replyTo, and from
  const finalTo = sanitizeAddressForEnvironment(payload.to);
  const finalReplyTo = sanitizeAddressForEnvironment(rawReplyTo);
  const finalFrom = sanitizeAddressForEnvironment(rawFrom);

  const tx = getTransporter();

  await tx.sendMail({
    from: finalFrom,
    replyTo: finalReplyTo,
    to: finalTo,
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
    attachments: payload.attachments,
  });
}
