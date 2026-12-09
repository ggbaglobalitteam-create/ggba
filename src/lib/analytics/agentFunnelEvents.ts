import { z } from "zod";

export const agentFunnelEvent = "agent_application_activity";
export const agentCancellationEvent = "agent_application_cancelled";

const cancelledDraft = z.object({ visaConfigKey: z.string(), step: z.number().int().min(0).max(50) });

const blockerReasons = ["FORM_VALIDATION", "FORM_SAVE", "SUBMISSION", "DOCUMENT_SIZE", "DOCUMENT_FORMAT", "DOCUMENT_UPLOAD", "PAYMENT", "APPOINTMENT"] as const;
export type AgentBlocker = (typeof blockerReasons)[number];

export const agentBlockerLabels: Record<AgentBlocker, string> = {
  FORM_VALIDATION: "Form validation",
  FORM_SAVE: "Form save failed",
  SUBMISSION: "Form submission failed",
  DOCUMENT_SIZE: "Document exceeded the size limit",
  DOCUMENT_FORMAT: "Document format was rejected",
  DOCUMENT_UPLOAD: "Document upload failed",
  PAYMENT: "Payment could not be recorded",
  APPOINTMENT: "Appointment could not be booked",
} as const;

export const agentFunnelProperties = z.discriminatedUnion("kind", [
  z.object({ kind: z.enum(["gateway_opened", "draft_created"]), attemptId: z.uuid() }),
  z.object({
    kind: z.literal("blocked"),
    applicationId: z.string().min(1).max(64),
    reason: z.enum(blockerReasons),
    step: z.number().int().min(0).max(50).optional(),
  }),
]);

export function summarizeAgentActivity(
  events: { name: string; userId: string | null; properties: unknown; createdAt: Date }[],
  applications: Map<string, { visaConfigKey: string }>,
  stepLabels: Record<string, { formSteps: string[] }>,
  staleBefore: Date,
) {
  const opened = new Map<string, Date>();
  const drafts = new Set<string>();
  const blockers = new Map<string, { label: string; applications: Set<string> }>();
  const cancellations = new Map<string, number>();
  const latestBlocker = new Map<string, Date>();

  for (const row of events) {
    if (row.name === agentCancellationEvent) {
      const event = cancelledDraft.safeParse(row.properties);
      if (event.success) {
        const { visaConfigKey, step } = event.data;
        const label = stepLabels[visaConfigKey]?.formSteps[step] ?? `Step ${step + 1}`;
        cancellations.set(label, (cancellations.get(label) ?? 0) + 1);
      }
      continue;
    }
    const parsed = agentFunnelProperties.safeParse(row.properties);
    if (!row.userId || !parsed.success) continue;
    const event = parsed.data;
    if (event.kind === "blocked") {
      const app = applications.get(event.applicationId);
      if (!app) continue;
      const previous = latestBlocker.get(event.applicationId);
      if (!previous || row.createdAt > previous) latestBlocker.set(event.applicationId, row.createdAt);
      const step = event.step === undefined ? null : stepLabels[app.visaConfigKey]?.formSteps[event.step] ?? `Step ${event.step + 1}`;
      const label = step ? `${agentBlockerLabels[event.reason]} · ${step}` : agentBlockerLabels[event.reason];
      const entry = blockers.get(label) ?? { label, applications: new Set<string>() };
      entry.applications.add(event.applicationId);
      blockers.set(label, entry);
    } else {
      const key = `${row.userId}:${event.attemptId}`;
      if (event.kind === "draft_created") drafts.add(key);
      else {
        const firstSeen = opened.get(key);
        if (!firstSeen || row.createdAt < firstSeen) opened.set(key, row.createdAt);
      }
    }
  }

  let converted = 0;
  let stalled = 0;
  for (const [key, date] of opened) {
    if (drafts.has(key)) converted++;
    else if (date <= staleBefore) stalled++;
  }
  return {
    latestBlocker,
    gateway: { opened: opened.size, converted, stalled, inProgress: opened.size - converted - stalled },
    cancellations: Array.from(cancellations, ([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    blockers: Array.from(blockers.values(), ({ label, applications }) => ({ label, count: applications.size }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
  };
}
