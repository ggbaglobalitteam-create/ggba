import { z } from "zod";

/** Variables the send pipeline can currently resolve for every recipient. */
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
  variables: z.array(z.enum(WHATSAPP_VARIABLES)).max(10).default([]),
  isSystem: z.boolean().default(false),
});

export type WhatsAppTemplateInput = z.infer<typeof whatsappTemplateInputSchema>;

export function templateBodyNumbers(body: string): number[] {
  const numbers = Array.from(body.matchAll(/\{\{\s*(\d+)\s*\}\}/g), (match) => Number(match[1]));
  return Array.from(new Set(numbers)).sort((a, b) => a - b);
}

/**
 * Meta needs positional placeholders ({{1}}, {{2}}, ...) and the local variable
 * list maps each position to a resolvable value. This keeps both in lockstep so
 * a template can never be saved with a parameter the sender cannot fill.
 */
export function validateTemplateInput(input: WhatsAppTemplateInput): string | null {
  if (input.isSystem && !SYSTEM_TEMPLATE_EVENT_KEYS.includes(input.name as (typeof SYSTEM_TEMPLATE_EVENT_KEYS)[number])) {
    return "System templates must use one of the listed event keys as their name.";
  }

  if (input.headerText && /\{\{/.test(input.headerText)) {
    return "Header text cannot contain variables; use the body for personalisation.";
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
    const examples: Record<WhatsAppVariable, string> = {
      firstName: "Alex",
      portalUrl: "https://ggbaglobal.com/portal",
    };
    components.push({
      type: "BODY",
      text: input.body,
      example: { body_text: [input.variables.map((key) => examples[key])] },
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
