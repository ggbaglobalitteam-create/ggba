/**
 * Pure reminder rules. No Prisma, no network — everything here is a function of
 * dates and plain data so the business rules can be reasoned about (and tested)
 * without a database.
 */

export const REMINDER_RULES = ["KYC_INCOMPLETE", "INACTIVE", "PENDING_WORK"] as const;
export type ReminderRule = (typeof REMINDER_RULES)[number];

export const REMINDER_RULE_LABELS: Record<ReminderRule, string> = {
  KYC_INCOMPLETE: "Incomplete registration / KYC",
  INACTIVE: "Agent inactivity",
  PENDING_WORK: "Pending work under agent",
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function isReminderRule(value: unknown): value is ReminderRule {
  return typeof value === "string" && (REMINDER_RULES as readonly string[]).includes(value);
}

export function daysBetween(now: Date, then: Date): number {
  return Math.floor((now.getTime() - then.getTime()) / DAY_MS);
}

export function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export type ReminderConfig = {
  kycStartDays: number;
  kycRepeatDays: number;
  kycMaxAttempts: number;
  inactiveDays: number;
  inactiveRepeatDays: number;
  inactiveMaxAttempts: number;
  pendingDays: number;
  pendingRepeatDays: number;
  pendingMaxAttempts: number;
  inboxMessageLimit: number;
  perRunCap: number;
};

function readInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function getReminderConfig(env: NodeJS.ProcessEnv = process.env): ReminderConfig {
  return {
    kycStartDays: readInt(env.REMINDER_KYC_START_DAYS, 2),
    kycRepeatDays: readInt(env.REMINDER_KYC_REPEAT_DAYS, 2),
    kycMaxAttempts: readInt(env.REMINDER_KYC_MAX_ATTEMPTS, 5),
    inactiveDays: readInt(env.REMINDER_INACTIVE_DAYS, 21),
    inactiveRepeatDays: readInt(env.REMINDER_INACTIVE_REPEAT_DAYS, 7),
    inactiveMaxAttempts: readInt(env.REMINDER_INACTIVE_MAX_ATTEMPTS, 3),
    pendingDays: readInt(env.REMINDER_PENDING_DAYS, 3),
    pendingRepeatDays: readInt(env.REMINDER_PENDING_REPEAT_DAYS, 3),
    pendingMaxAttempts: readInt(env.REMINDER_PENDING_MAX_ATTEMPTS, 3),
    inboxMessageLimit: readInt(env.REMINDER_INBOX_ITEMS, 5),
    perRunCap: readInt(env.REMINDER_PER_RUN_CAP, 200),
  };
}

export function isReminderDryRun(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.REMINDER_DRY_RUN ?? "").toLowerCase() === "true";
}

// ---------------------------------------------------------------------------
// KYC completeness
// ---------------------------------------------------------------------------

export const REQUIRED_AGENT_DOCUMENTS = [
  "BUSINESS_REGISTRATION",
  "TAX_PAN",
  "IDENTITY_DOCUMENT",
] as const;

export type AgentProfileFields = {
  companyName?: string | null;
  address?: string | null;
  businessRegistrationNo?: string | null;
  taxId?: string | null;
};

function hasText(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function isAgentProfileComplete(profile: AgentProfileFields | null | undefined): boolean {
  if (!profile) return false;
  return (
    hasText(profile.companyName) &&
    hasText(profile.address) &&
    hasText(profile.businessRegistrationNo) &&
    hasText(profile.taxId)
  );
}

export function missingAgentProfileFields(profile: AgentProfileFields | null | undefined): string[] {
  const missing: string[] = [];
  if (!hasText(profile?.companyName)) missing.push("Company name");
  if (!hasText(profile?.address)) missing.push("Business address");
  if (!hasText(profile?.businessRegistrationNo)) missing.push("Business registration number");
  if (!hasText(profile?.taxId)) missing.push("Tax ID");
  return missing;
}

export function missingAgentDocuments(documentTypes: string[]): string[] {
  const present = new Set(documentTypes);
  return REQUIRED_AGENT_DOCUMENTS.filter((type) => !present.has(type));
}

export function isAgentKycComplete(
  profile: AgentProfileFields | null | undefined,
  documentTypes: string[]
): boolean {
  return isAgentProfileComplete(profile) && missingAgentDocuments(documentTypes).length === 0;
}

// ---------------------------------------------------------------------------
// Send cadence
// ---------------------------------------------------------------------------

export type ReminderHistory = {
  attempts: number;
  lastSentAt: Date | null;
};

export type SendDecisionInput = {
  now: Date;
  eligibleSince: Date;
  history: ReminderHistory;
  startDays: number;
  repeatDays: number;
  maxAttempts: number;
};

export type SendDecision = {
  shouldSend: boolean;
  reason: "TOO_EARLY" | "THROTTLED" | "MAX_ATTEMPTS" | "SEND";
  daysSinceEligible: number;
  daysSinceLastSend: number | null;
};

export function decideSend(input: SendDecisionInput): SendDecision {
  const { now, eligibleSince, history, startDays, repeatDays, maxAttempts } = input;
  const daysSinceEligible = daysBetween(now, eligibleSince);
  const daysSinceLastSend = history.lastSentAt ? daysBetween(now, history.lastSentAt) : null;

  if (history.attempts >= maxAttempts) {
    return { shouldSend: false, reason: "MAX_ATTEMPTS", daysSinceEligible, daysSinceLastSend };
  }
  if (daysSinceEligible < startDays) {
    return { shouldSend: false, reason: "TOO_EARLY", daysSinceEligible, daysSinceLastSend };
  }
  if (daysSinceLastSend !== null && daysSinceLastSend < repeatDays) {
    return { shouldSend: false, reason: "THROTTLED", daysSinceEligible, daysSinceLastSend };
  }
  return { shouldSend: true, reason: "SEND", daysSinceEligible, daysSinceLastSend };
}

/**
 * Dedupe key for the KYC / inactivity rules: one reminder per cadence window.
 * The repeat interval is already enforced by {@link decideSend}, so a daily key
 * protects against two runs on the same calendar day.
 */
export function dailyDedupeKey(now: Date): string {
  return utcDateKey(now);
}

/**
 * Dedupe key for aggregated pending-work reminders: the message content is the
 * set of application ids, so the key changes when the set changes. Resolving an
 * application therefore produces a new (correct) message only if other items
 * are still stale.
 */
export function pendingWorkDedupeKey(applicationIds: string[]): string {
  const key = [...applicationIds].sort().join("|");
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return `pw:${(hash >>> 0).toString(36)}`;
}

export type PendingApplicationSummary = {
  id: string;
  reference: string;
  destinationCountry: string;
  status: string;
  updatedAt: Date;
  missingDocuments: number;
  formNotSubmitted: boolean;
};

export function isFormSubmitted(formData: unknown): boolean {
  if (!formData || typeof formData !== "object") return false;
  const submittedAt = (formData as Record<string, unknown>).__submittedAt;
  return typeof submittedAt === "string" && submittedAt.trim().length > 0;
}

export function hasPendingDocumentWork(documents: Array<{ status: string }>): boolean {
  return documents.some((doc) => doc.status === "PENDING" || doc.status === "REJECTED");
}

/**
 * A single application is "pending work" when it is still open for the agent and
 * something is missing either from the form or from the document set.
 */
export function isApplicationPendingWork(input: {
  status: string;
  formData: unknown;
  documents: Array<{ status: string }>;
}): boolean {
  if (input.status !== "PENDING" && input.status !== "REQUIRES_INFO") return false;
  return !isFormSubmitted(input.formData) || hasPendingDocumentWork(input.documents);
}

export function summarizePendingApplication(input: {
  id: string;
  reference: string;
  destinationCountry: string;
  status: string;
  updatedAt: Date;
  formData: unknown;
  documents: Array<{ status: string }>;
}): PendingApplicationSummary {
  const pending = input.documents.filter(
    (doc) => doc.status === "PENDING" || doc.status === "REJECTED"
  );
  return {
    id: input.id,
    reference: input.reference,
    destinationCountry: input.destinationCountry,
    status: input.status,
    updatedAt: input.updatedAt,
    missingDocuments: pending.length,
    formNotSubmitted: !isFormSubmitted(input.formData),
  };
}
