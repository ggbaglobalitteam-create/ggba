export interface EmailTemplateDefinition {
  id?: string;
  name: string;
  category: "ANNOUNCEMENT" | "REMINDER" | "MARKETING" | "SYSTEM" | "GENERAL";
  subject: string;
  body: string;
  isSystem?: boolean;
  actionText?: string;
  actionUrl?: string;
}

export const SEED_EMAIL_TEMPLATES: EmailTemplateDefinition[] = [
  {
    id: "tpl_agent_announcement",
    name: "Agent Operational & Policy Update",
    category: "ANNOUNCEMENT",
    subject: "[GGBA Global] Important Operational & Policy Update for Registered Partners",
    body: `Dear {{name}},

We are writing to inform all valued partner agencies of an important operational update regarding immigration and visa application processing at GGBA Global.

Summary of Updates:
• Updated consular filing requirements for student and tourist visas taking effect this month.
• Enhanced document verification standards to accelerate embassy clearance.
• Real-time application tracking is now active for all accredited agents on the GGBA Portal.

Please review your active applicant dossiers and ensure all submitted documents conform to the updated guidelines. If you or your team have questions, our dedicated partner support desk is available to assist you.

Thank you for your continued partnership and dedication to service excellence.

Warm regards,
GGBA Global Partner Operations Team`,
    actionText: "Review in Agent Portal",
    actionUrl: "{{portalUrl}}/portal/agent/dashboard",
    isSystem: true,
  },
  {
    id: "tpl_doc_reminder",
    name: "Outstanding Documents & KYC Reminder",
    category: "REMINDER",
    subject: "[Action Required] Outstanding Documents for Your GGBA Global Submissions",
    body: `Dear {{name}},

Our processing team has identified outstanding documents or pending KYC verifications required to advance your active applications.

Action Items:
• Review the pending document requests listed in your dashboard.
• Upload clear, high-resolution color copies (PDF or JPG format).
• Ensure all identity certificates and translation seals are clearly legible.

Prompt submission ensures your applications proceed to consular review without delay. Please log in to your portal immediately to complete these uploads.

Warm regards,
GGBA Global Documentation & Compliance Center`,
    actionText: "Upload Outstanding Documents",
    actionUrl: "{{portalUrl}}/portal/agent/applications",
    isSystem: true,
  },
  {
    id: "tpl_program_launch",
    name: "New Visa Category & Destination Launch",
    category: "MARKETING",
    subject: "[New Opportunity] Announcing New Visa & Immigration Programs at GGBA Global",
    body: `Dear {{name}},

GGBA Global is pleased to announce the official opening of several new immigration pathways and study abroad routes for the upcoming intake cycle.

Newly Opened Pathways:
• Premium European Schengen Business & Tourism Fast-Track
• University Placement & Student Visas for Premier Global Institutions
• Direct Investor & Skilled Migration Advisory Programs

These programs are now fully integrated into the GGBA Agent Portal. You may begin registering eligible candidates immediately and access customized marketing collateral.

Let's expand your agency's success together.

Warm regards,
GGBA Global Business Development`,
    actionText: "Explore New Programs",
    actionUrl: "{{portalUrl}}/portal/agent/applications/new",
    isSystem: true,
  },
  {
    id: "tpl_maintenance_notice",
    name: "Scheduled Portal Maintenance Window",
    category: "SYSTEM",
    subject: "[Notice] Scheduled GGBA Portal Maintenance Window",
    body: `Dear {{name}},

Please be advised that the GGBA Global Online Portal will undergo scheduled technical maintenance and system infrastructure upgrades.

Maintenance Schedule:
• Window: This Saturday, 11:00 PM UTC to 3:00 AM UTC (4 hours duration)
• Expected Impact: The Agent and Applicant Portals may experience brief periods of unavailability during database optimization.

All application data, uploaded documents, and appointment bookings remain secure. We recommend completing any urgent form submissions prior to the start of this window.

We appreciate your understanding as we work to enhance our platform's speed and security.

Best regards,
GGBA Global Infrastructure & IT Operations`,
    actionText: "Visit Portal Status",
    actionUrl: "{{portalUrl}}",
    isSystem: true,
  },
  {
    id: "tpl_urgent_action",
    name: "Urgent Review on Active Visa Applications",
    category: "REMINDER",
    subject: "[Urgent Review] Action Required on Active Visa Applications",
    body: `Dear {{name}},

This is an urgent advisory regarding one or more active applications under your management that require immediate consular rectification or additional client details.

Embassy guidelines require clarifications to be submitted within 48 hours of notification. Failing to respond within the designated window may result in processing delays or consular rejection.

Please access your agent management queue immediately to view the specific applications requiring action and submit the requested clarifications.

Sincerely,
GGBA Global Consular Liaison Desk`,
    actionText: "Resolve Urgent Queries",
    actionUrl: "{{portalUrl}}/portal/agent/applications",
    isSystem: true,
  },
  {
    id: "tpl_welcome_partner",
    name: "Welcome to GGBA Global Partner Network",
    category: "MARKETING",
    subject: "Welcome to the GGBA Global Accredited Partner Network",
    body: `Dear {{name}},

On behalf of the executive leadership at GGBA Global, we are thrilled to welcome {{companyName}} to our international network of accredited immigration and education advisory partners.

As an accredited GGBA partner, you have access to:
• Direct submission pipelines for European and international visas.
• Dedicated account managers and priority consular support.
• Competitive commission structures and rapid processing updates.

Your dedicated agent portal is fully active. Feel free to explore our visa guides, register prospective clients, and reach out to our team whenever you need support.

We look forward to a rewarding and long-term partnership.

Executive Office,
GGBA Global International Advisory`,
    actionText: "Access Your Agent Portal",
    actionUrl: "{{portalUrl}}/portal/agent/dashboard",
    isSystem: true,
  },
  {
    id: "tpl_custom_blank",
    name: "Custom Blank Announcement",
    category: "GENERAL",
    subject: "[GGBA Global] Official Notice for Partners",
    body: `Dear {{name}},

We would like to share an important announcement with you regarding your account and active services with GGBA Global.

[Enter your custom message, updates, bullet points, or instructions here]

Please feel free to reach out to our administration team if you have any questions or require assistance.

Warm regards,
GGBA Global Administration`,
    actionText: "Open Portal",
    actionUrl: "{{portalUrl}}",
    isSystem: true,
  },
];

export const DEFAULT_EMAIL_TEMPLATES = SEED_EMAIL_TEMPLATES;


/**
 * Replaces dynamic variables: {{name}}, {{firstName}}, {{companyName}}, {{email}}, {{portalUrl}}, {{year}}
 */
export function renderTemplate(text: string | undefined | null, data: Record<string, string | undefined>): string {
  if (!text) return "";
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => {
    return data[key] !== undefined ? String(data[key]) : "";
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Wraps email text/body into GGBA Global's responsive luxury HTML layout.
 */
export function wrapInGgbaEmailLayout(
  rawBody: string,
  options: {
    subject: string;
    actionText?: string;
    actionUrl?: string;
    plainText?: boolean;
    links?: { label: string; url: string }[];
  }
): string {
  // If the body already contains HTML tags, use it; otherwise convert paragraphs and newlines
  const isHtml = !options.plainText && /<\/?[a-z][\s\S]*>/i.test(rawBody);

  let formattedBody = rawBody;
  if (!isHtml) {
    formattedBody = escapeHtml(rawBody)
      .split(/\n\s*\n/)
      .map((paragraph) => {
        const withBreaks = paragraph.replace(/\n/g, "<br />");
        return `<p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: #374151;">${withBreaks}</p>`;
      })
      .join("");
  }

  const links = options.links?.length
    ? `<ul style="margin: 0 0 16px 0; padding-left: 24px;">${options.links.map(({ label, url }) =>
        `<li style="margin-bottom: 8px;"><a href="${escapeHtml(url)}" style="color: #0F1B2D;">${escapeHtml(label)}</a></li>`
      ).join("")}</ul>`
    : "";

  const ctaButton =
    options.actionText && options.actionUrl
      ? `
      <div style="text-align: center; margin: 32px 0 24px 0;">
        <a href="${escapeHtml(options.actionUrl)}" style="background-color: #0F1B2D; color: #FFFFFF; font-size: 14px; font-weight: 700; text-decoration: none; padding: 14px 34px; border-radius: 8px; display: inline-block; border: 1px solid #C6A96A; box-shadow: 0 3px 10px rgba(15, 27, 45, 0.25);">
          ${escapeHtml(options.actionText)} →
        </a>
      </div>
    `
      : "";

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(options.subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1F2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F8FAFC; padding: 36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 620px; background-color: #FFFFFF; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #E5E7EB;">
          <!-- Top Navy & Gold Header -->
          <tr>
            <td style="background-color: #0F1B2D; padding: 26px 32px; text-align: left; border-bottom: 2px solid #C6A96A;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <div style="font-size: 21px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.5px;">
                      GGBA <span style="color: #C6A96A; font-weight: 400;">GLOBAL</span>
                    </div>
                    <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #94A3B8; margin-top: 4px;">
                      Immigration & Visa Advisory Platform
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Email Content Area -->
          <tr>
            <td style="padding: 36px 32px;">
              <h1 style="font-size: 20px; font-weight: 700; color: #111827; margin: 0 0 20px 0; line-height: 1.35; letter-spacing: -0.3px;">
                ${escapeHtml(options.subject)}
              </h1>

              <div style="color: #374151; font-size: 15px; line-height: 1.6;">
                ${formattedBody}
                ${links}
              </div>

              ${ctaButton}
            </td>
          </tr>

          <!-- Luxury Security & Disclaimer Footer -->
          <tr>
            <td style="background-color: #F9FAFB; padding: 22px 32px; border-top: 1px solid #E5E7EB; text-align: left;">
              <p style="font-size: 12px; line-height: 1.5; color: #6B7280; margin: 0 0 8px 0;">
                This communication was sent by GGBA Global Administration. You are receiving this notice because you are a registered partner or user on the GGBA Global Visa Portal.
              </p>
              <p style="font-size: 11px; color: #9CA3AF; margin: 0;">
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
