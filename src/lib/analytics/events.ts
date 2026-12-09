/**
 * Allow-listed analytics events. Anything not in this list is rejected by the
 * collector, and no event may carry PII in `properties`.
 */

export const FUNNEL_STEPS = [
  "register_started",
  "register_completed",
  "otp_verified",
  "agent_profile_completed",
  "application_created",
  "documents_started",
  "documents_completed",
  "application_submitted",
  "payment_started",
  "payment_completed",
] as const;

export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export const FUNNEL_STEP_LABELS: Record<FunnelStep, string> = {
  register_started: "Started registration",
  register_completed: "Account created",
  otp_verified: "Email verified",
  agent_profile_completed: "Agent profile completed",
  application_created: "Application started",
  documents_started: "Documents started",
  documents_completed: "Documents completed",
  application_submitted: "Application submitted",
  payment_started: "Payment started",
  payment_completed: "Payment completed",
};

export const EXTRA_EVENTS = [
  "page_view",
  "form_step_completed",
  "agent_application_activity",
  "chatbot_unanswered",
  "marketing_download",
  "whatsapp_support_click",
] as const;

export const ANALYTICS_EVENTS = [...FUNNEL_STEPS, ...EXTRA_EVENTS] as const;
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

export function isAnalyticsEventName(value: unknown): value is AnalyticsEventName {
  return typeof value === "string" && (ANALYTICS_EVENTS as readonly string[]).includes(value);
}

export function isFunnelStep(value: string): value is FunnelStep {
  return (FUNNEL_STEPS as readonly string[]).includes(value);
}

/** Keys that would indicate PII; silently dropped by the collector. */
export const BLOCKED_PROPERTY_KEYS = ["email", "phone", "name", "password", "token", "address"];

export function sanitizeProperties(
  input: Record<string, string | number | boolean> | undefined
): Record<string, string | number | boolean> {
  if (!input) return {};
  const output: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(input)) {
    const normalized = key.toLowerCase();
    if (BLOCKED_PROPERTY_KEYS.some((blocked) => normalized.includes(blocked))) continue;
    if (typeof value === "string" && value.length > 200) continue;
    output[key.slice(0, 60)] = value;
  }
  return output;
}
