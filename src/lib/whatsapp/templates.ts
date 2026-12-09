import { z } from "zod";

/** Variables the automated transactional send pipeline resolves for every recipient. */
export const WHATSAPP_VARIABLES = ["firstName", "portalUrl"] as const;
export type WhatsAppVariable = (typeof WHATSAPP_VARIABLES)[number];

/** Event keys that transactional code looks up by name (isSystem = true). */
export const SYSTEM_TEMPLATE_EVENTS = [
  { key: "AGENT_KYC_REQUEST", label: "Agent onboarding — KYC request" },
  { key: "KYC_INCOMPLETE", label: "Reminder — KYC incomplete" },
  { key: "INACTIVE", label: "Reminder — inactive for 3 weeks" },
  { key: "PENDING_WORK", label: "Reminder — pending work for 5 days" },
  { key: "APPLICATION_DOCUMENT_UPLOADED", label: "Agent alert — document uploaded" },
  { key: "APPLICATION_DOCUMENT_REVIEWED", label: "Agent alert — document reviewed" },
  { key: "APPLICATION_STATUS_CHANGED", label: "Agent alert — application status changed" },
  { key: "APPLICATION_MESSAGE", label: "Agent alert — new case message" },
] as const;

export const SYSTEM_TEMPLATE_EVENT_KEYS = SYSTEM_TEMPLATE_EVENTS.map((item) => item.key);

export type DefaultWhatsAppTemplateSeed = {
  name: string;
  metaTemplateName: string;
  language: string;
  category: "UTILITY" | "MARKETING";
  headerText?: string | null;
  footerText?: string | null;
  body: string;
  variables: string[];
  isSystem: boolean;
};

export const DEFAULT_WHATSAPP_TEMPLATES: DefaultWhatsAppTemplateSeed[] = [
  {
    name: "AGENT_KYC_REQUEST",
    metaTemplateName: "ggba_agent_kyc_prompt",
    language: "en",
    category: "UTILITY",
    headerText: "GGBA Global Partner Onboarding",
    footerText: "GGBA Global Partner Operations",
    body: "Hello {{1}}, welcome to GGBA Global! Your basic partner account is created. Please upload your Business Registration, Tax/PAN, and Director ID documents at {{2}} to activate your agency portal.",
    variables: ["firstName", "portalUrl"],
    isSystem: true,
  },
  {
    name: "APPLICATION_STATUS_CHANGED",
    metaTemplateName: "ggba_application_update",
    language: "en",
    category: "UTILITY",
    headerText: "Application Status Update",
    footerText: "GGBA Global Operations",
    body: "Hello {{1}}, there is a new update on one of your assigned applications. Review full details in your GGBA Global portal at {{2}} at your convenience.",
    variables: ["firstName", "portalUrl"],
    isSystem: true,
  },
  {
    name: "KYC_INCOMPLETE",
    metaTemplateName: "ggba_kyc_reminder",
    language: "en",
    category: "UTILITY",
    headerText: "KYC Verification Reminder",
    footerText: "GGBA Global Compliance",
    body: "Reminder for {{1}}: Your GGBA Global agent KYC verification is still incomplete. Upload your required documents at {{2}} to unlock client submissions.",
    variables: ["firstName", "portalUrl"],
    isSystem: true,
  },
  {
    name: "INACTIVE",
    metaTemplateName: "ggba_inactive_reminder",
    language: "en",
    category: "UTILITY",
    headerText: "Partner Portal Check-In",
    footerText: "GGBA Global Partner Support",
    body: "Hello {{1}}, we noticed you haven't logged into your GGBA Global portal recently. Sign in at {{2}} to review pending cases and partner updates.",
    variables: ["firstName", "portalUrl"],
    isSystem: true,
  },
  {
    name: "PENDING_WORK",
    metaTemplateName: "ggba_pending_work_reminder",
    language: "en",
    category: "UTILITY",
    headerText: "Action Required on Case",
    footerText: "GGBA Global Operations",
    body: "Action required for {{1}}: One or more client applications under your agency have pending items awaiting review. Open your portal at {{2}} to proceed.",
    variables: ["firstName", "portalUrl"],
    isSystem: true,
  },
  {
    name: "Partner Announcement",
    metaTemplateName: "ggba_partner_announcement",
    language: "en",
    category: "MARKETING",
    headerText: "GGBA Global Partner Update",
    footerText: "Reply STOP to opt out",
    body: "Hello {{1}}, we have shared new destination guidance and partner updates on the portal. Visit {{2}} to explore the latest resources.",
    variables: ["firstName", "portalUrl"],
    isSystem: false,
  },
];

const metaName = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9_]+$/, "Use lowercase letters, numbers and underscores only.");

const language = z
  .string()
  .trim()
  .regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/, "Use a Meta language code such as en or en_US.");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value ? value : null));

export const whatsappTemplateInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  metaTemplateName: metaName,
  language: language.default("en_US"),
  category: z.enum(["UTILITY", "MARKETING"]).default("UTILITY"),
  headerText: optionalText(60),
  body: z.string().trim().min(1).max(1024),
  footerText: optionalText(60),
  variables: z.array(z.string().trim().min(1).max(50)).max(10).default([]),
  isSystem: z.boolean().default(false),
});

export type WhatsAppTemplateInput = z.infer<typeof whatsappTemplateInputSchema>;

export function templateBodyNumbers(body: string): number[] {
  const numbers = Array.from(body.matchAll(/\{\{\s*(\d+)\s*\}\}/g), (match) => Number(match[1]));
  return Array.from(new Set(numbers)).sort((a, b) => a - b);
}

/**
 * Validates template structure, Meta placeholder rules (no leading/trailing variables),
 * and system variable mappings.
 */
export function validateTemplateInput(input: WhatsAppTemplateInput): string | null {
  if (
    input.isSystem &&
    !SYSTEM_TEMPLATE_EVENT_KEYS.includes(input.name as (typeof SYSTEM_TEMPLATE_EVENT_KEYS)[number])
  ) {
    return "System templates must use one of the listed event keys as their name.";
  }

  if (
    input.isSystem &&
    input.variables.some((key) => !(WHATSAPP_VARIABLES as readonly string[]).includes(key))
  ) {
    return `System templates can only use automated variables: ${WHATSAPP_VARIABLES.join(", ")}.`;
  }

  if (input.headerText && /\{\{/.test(input.headerText)) {
    return "Header text cannot contain variables; use the body for personalisation.";
  }

  const trimmedBody = input.body.trim();
  if (/^\{\{\s*\d+\s*\}\}/.test(trimmedBody) || /\{\{\s*\d+\s*\}\}$/.test(trimmedBody)) {
    return "Meta policy: variables cannot be at the very start or very end of the template body. Add text before/after placeholders.";
  }

  const placeholders = templateBodyNumbers(input.body);
  const expected = Array.from({ length: input.variables.length }, (_, index) => index + 1);
  if (
    placeholders.length !== expected.length ||
    placeholders.some((value, index) => value !== expected[index])
  ) {
    return `The body placeholders must be {{1}} to {{${input.variables.length || 0}}}, matching the ${input.variables.length} selected variable(s).`;
  }

  return null;
}

export function buildMetaComponents(input: WhatsAppTemplateInput) {
  const components: Array<Record<string, unknown>> = [];

  if (input.headerText) {
    components.push({ type: "HEADER", format: "TEXT", text: input.headerText });
  }

  const placeholders = templateBodyNumbers(input.body);
  if (placeholders.length > 0) {
    const sampleMap: Record<string, string> = {
      firstName: "Alex",
      name: "Alex Partner",
      companyName: "Global Partner Ltd",
      portalUrl: "https://ggbaglobal.com/portal",
    };
    const samples = input.variables.map(
      (key, idx) => sampleMap[key] || `Sample_${idx + 1}`
    );
    components.push({
      type: "BODY",
      text: input.body,
      example: { body_text: [samples] },
    });
  } else {
    components.push({ type: "BODY", text: input.body });
  }

  if (input.footerText) {
    components.push({ type: "FOOTER", text: input.footerText });
  }

  return components;
}

type MetaComponent = { type?: string; text?: string };

/** Reads the BODY text back from a Meta template payload. */
export function metaBodyFromComponents(components: unknown): string | null {
  if (!Array.isArray(components)) return null;
  const body = components.find((component) => {
    const item = component as MetaComponent;
    return item.type === "BODY" && typeof item.text === "string";
  }) as MetaComponent | undefined;
  return body?.text ?? null;
}

/** Replaces `{{1}}`, `{{2}}`, ... placeholders in a template preview string. */
export function renderWhatsAppTemplatePreview(
  body: string,
  orderedValues: string[]
): string {
  return body.replace(/\{\{(\d+)\}\}/g, (_match, indexStr: string) => {
    const idx = Number.parseInt(indexStr, 10) - 1;
    const val = orderedValues[idx];
    return val !== undefined && val !== "" ? val : `{{${indexStr}}}`;
  });
}
