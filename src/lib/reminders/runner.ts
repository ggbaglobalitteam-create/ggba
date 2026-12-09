import { queueWhatsAppUpdate } from "@/lib/whatsapp/queue";
import { prisma } from "@/lib/prisma";
import { createNotifications } from "@/lib/notifications";
import { agentDocumentUploadPath, firstPendingUpload, PENDING_WORK_REMINDER_TITLE } from "./links";
import {
  sendInactiveReminderEmail,
  sendKycReminderEmail,
  sendPendingWorkReminderEmail,
} from "@/lib/email/reminderEmails";
import {
  dailyDedupeKey,
  decideSend,
  getReminderConfig,
  isAgentKycComplete,
  isApplicationPendingWork,
  isReminderDryRun,
  summarizePendingApplication,
  type PendingApplicationSummary,
  type ReminderConfig,
  type ReminderHistory,
  type ReminderRule,
} from "@/lib/reminders/rules";

export type ReminderRuleResult = {
  rule: ReminderRule;
  candidates: number;
  sent: number;
  failed: number;
  skipped: number;
  details: Array<{
    userId?: string;
    email?: string;
    outcome: "SENT" | "FAILED" | "SKIPPED" | "DRY_RUN";
    reason?: string;
    error?: string;
  }>;
};

export type ReminderRunSummary = {
  startedAt: string;
  finishedAt: string;
  dryRun: boolean;
  results: ReminderRuleResult[];
};

type HistoryMap = Map<string, ReminderHistory>;

async function loadHistory(rule: ReminderRule, userIds: string[]): Promise<HistoryMap> {
  const map: HistoryMap = new Map();
  if (!userIds.length) return map;

  const logs = await prisma.reminderLog.findMany({
    where: { rule, userId: { in: userIds }, channel: "EMAIL", status: { in: ["SENT", "CLAIMED"] } },
    select: { userId: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });

  for (const log of logs) {
    const current = map.get(log.userId) ?? { attempts: 0, lastSentAt: null };
    current.attempts += 1;
    if (!current.lastSentAt || log.createdAt > current.lastSentAt) {
      current.lastSentAt = log.createdAt;
    }
    map.set(log.userId, current);
  }
  return map;
}

async function claimReminder(userId: string, rule: ReminderRule, dedupeKey: string) {
  const result = await prisma.reminderLog.createMany({
    data: [{ userId, rule, dedupeKey, channel: "EMAIL", status: "CLAIMED" }],
    skipDuplicates: true,
  });
  return result.count === 1;
}

async function recordReminder(params: {
  userId: string;
  rule: ReminderRule;
  dedupeKey: string;
  status: "SENT" | "FAILED";
  error?: string;
}) {
  await prisma.reminderLog.update({
    where: { userId_rule_dedupeKey_channel: {
      userId: params.userId, rule: params.rule, dedupeKey: params.dedupeKey, channel: "EMAIL",
    } },
    data: { status: params.status, error: params.error?.slice(0, 1000) },
  });
}

async function notifyInApp(userId: string, title: string, body: string, applicationId?: string) {
  try {
    await createNotifications(prisma, [{ userId, type: "SYSTEM", title, body, applicationId }]);
  } catch {
    // In-app notifications are best-effort; the email is the source of truth.
  }
}

function emptyResult(rule: ReminderRule): ReminderRuleResult {
  return { rule, candidates: 0, sent: 0, failed: 0, skipped: 0, details: [] };
}

// ---------------------------------------------------------------------------
// Rule: incomplete registration / KYC
// ---------------------------------------------------------------------------

export async function runKycReminders(
  config: ReminderConfig,
  dryRun: boolean
): Promise<ReminderRuleResult> {
  const result = emptyResult("KYC_INCOMPLETE");
  const now = new Date();
  const cutoff = new Date(now.getTime() - config.kycStartDays * 24 * 60 * 60 * 1000);

  const users = await prisma.user.findMany({
    where: {
      role: "AGENT",
      suspended: false,
      emailVerified: { not: null },
      createdAt: { lte: cutoff },
      agent: { is: { status: "PENDING" } },
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      createdAt: true,
      agent: {
        select: {
          companyName: true,
          address: true,
          businessRegistrationNo: true,
          taxId: true,
          documents: { select: { type: true, status: true } },
        },
      },
    },
    take: config.perRunCap,
    orderBy: { createdAt: "asc" },
  });

  result.candidates = users.length;
  if (!users.length) return result;

  const history = await loadHistory("KYC_INCOMPLETE", users.map((user) => user.id));
  const dedupeKey = dailyDedupeKey(now);

  for (const user of users) {
    const documentTypes = (user.agent?.documents ?? []).filter((doc) => doc.status !== "REJECTED").map((doc) => doc.type);
    if (!user.agent || isAgentKycComplete(user.agent, documentTypes)) {
      result.skipped += 1;
      continue;
    }

    const decision = decideSend({
      now,
      eligibleSince: user.createdAt,
      history: history.get(user.id) ?? { attempts: 0, lastSentAt: null },
      startDays: config.kycStartDays,
      repeatDays: config.kycRepeatDays,
      maxAttempts: config.kycMaxAttempts,
    });
    if (!decision.shouldSend) {
      result.skipped += 1;
      result.details.push({ userId: user.id, email: user.email, outcome: "SKIPPED", reason: decision.reason });
      continue;
    }

    if (dryRun) {
      result.details.push({ userId: user.id, email: user.email, outcome: "DRY_RUN", reason: "KYC_INCOMPLETE" });
      continue;
    }

    try {
      if (!(await claimReminder(user.id, "KYC_INCOMPLETE", dedupeKey))) {
        result.skipped += 1;
        continue;
      }
      await queueWhatsAppUpdate({
        event: "KYC_INCOMPLETE", key: dedupeKey, userId: user.id,
        path: "/portal/agent/upload-documents/self",

      }).catch(() => console.error("Could not queue WhatsApp reminder", "KYC_INCOMPLETE"));
      await sendKycReminderEmail({
        to: user.email,
        firstName: user.firstName,
        profile: user.agent,
        documentTypes,
      });
      await recordReminder({ userId: user.id, rule: "KYC_INCOMPLETE", dedupeKey, status: "SENT" });
      await notifyInApp(
        user.id,
        "Complete your KYC",
        "Your partner account is not fully verified yet. Upload the remaining documents to start receiving cases."
      );
      result.sent += 1;
      result.details.push({ userId: user.id, email: user.email, outcome: "SENT" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      await recordReminder({
        userId: user.id,
        rule: "KYC_INCOMPLETE",
        dedupeKey,
        status: "FAILED",
        error: message,
      }).catch(() => undefined);
      result.failed += 1;
      result.details.push({ userId: user.id, email: user.email, outcome: "FAILED", error: message });
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Rule: agent inactivity
// ---------------------------------------------------------------------------

export async function runInactiveReminders(
  config: ReminderConfig,
  dryRun: boolean
): Promise<ReminderRuleResult> {
  const result = emptyResult("INACTIVE");
  const now = new Date();

  const users = await prisma.user.findMany({
    where: {
      role: "AGENT",
      suspended: false,
      emailVerified: { not: null },
      agent: { isNot: null },
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      createdAt: true,
      activity: { select: { lastLoginAt: true } },
    },
    take: config.perRunCap,
    orderBy: { createdAt: "asc" },
  });

  result.candidates = users.length;
  if (!users.length) return result;

  const history = await loadHistory("INACTIVE", users.map((user) => user.id));
  const dedupeKey = dailyDedupeKey(now);

  for (const user of users) {
    const lastLoginAt = user.activity?.lastLoginAt ?? null;
    const eligibleSince = lastLoginAt ?? user.createdAt;
    const decision = decideSend({
      now,
      eligibleSince,
      history: history.get(user.id) ?? { attempts: 0, lastSentAt: null },
      startDays: config.inactiveDays,
      repeatDays: config.inactiveRepeatDays,
      maxAttempts: config.inactiveMaxAttempts,
    });
    if (!decision.shouldSend) {
      result.skipped += 1;
      result.details.push({ userId: user.id, email: user.email, outcome: "SKIPPED", reason: decision.reason });
      continue;
    }

    if (dryRun) {
      result.details.push({ userId: user.id, email: user.email, outcome: "DRY_RUN", reason: "INACTIVE" });
      continue;
    }

    try {
      if (!(await claimReminder(user.id, "INACTIVE", dedupeKey))) {
        result.skipped += 1;
        continue;
      }
      await queueWhatsAppUpdate({
        event: "INACTIVE", key: dedupeKey, userId: user.id,
        path: "/portal/agent/dashboard",

      }).catch(() => console.error("Could not queue WhatsApp reminder", "INACTIVE"));
      await sendInactiveReminderEmail({
        to: user.email,
        firstName: user.firstName,
        daysInactive: decision.daysSinceEligible,
        neverLoggedIn: !lastLoginAt,
      });
      await recordReminder({ userId: user.id, rule: "INACTIVE", dedupeKey, status: "SENT" });
      result.sent += 1;
      result.details.push({ userId: user.id, email: user.email, outcome: "SENT" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      await recordReminder({
        userId: user.id,
        rule: "INACTIVE",
        dedupeKey,
        status: "FAILED",
        error: message,
      }).catch(() => undefined);
      result.failed += 1;
      result.details.push({ userId: user.id, email: user.email, outcome: "FAILED", error: message });
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Rule: pending work under an agent
// ---------------------------------------------------------------------------

type AgentPendingWork = {
  agentUserId: string;
  agentEmail: string;
  agentFirstName: string;
  companyName: string | null;
  items: PendingApplicationSummary[];
};

async function collectPendingWork(config: ReminderConfig): Promise<AgentPendingWork[]> {
  const cutoff = new Date(Date.now() - config.pendingDays * 24 * 60 * 60 * 1000);

  const applications = await prisma.application.findMany({
    where: {
      agentId: { not: null },
      status: { in: ["PENDING", "REQUIRES_INFO"] },
      updatedAt: { lte: cutoff },
    },
    select: {
      id: true,
      destinationCountry: true,
      status: true,
      updatedAt: true,
      formData: true,
      agent: {
        select: {
          companyName: true,
          user: { select: { id: true, email: true, firstName: true, suspended: true } },
        },
      },
      documents: { select: { status: true } },
    },
    orderBy: { updatedAt: "asc" },
    take: config.perRunCap * 5,
  });

  const byAgent = new Map<string, AgentPendingWork>();
  for (const application of applications) {
    if (!application.agent || application.agent.user.suspended) continue;
    if (
      !isApplicationPendingWork({
        status: application.status,
        formData: application.formData,
        documents: application.documents,
      })
    ) {
      continue;
    }

    const userId = application.agent.user.id;
    const entry =
      byAgent.get(userId) ??
      ({
        agentUserId: userId,
        agentEmail: application.agent.user.email,
        agentFirstName: application.agent.user.firstName,
        companyName: application.agent.companyName,
        items: [],
      } satisfies AgentPendingWork);

    entry.items.push(
      summarizePendingApplication({
        id: application.id,
        reference: application.id,
        destinationCountry: application.destinationCountry,
        status: application.status,
        updatedAt: application.updatedAt,
        formData: application.formData,
        documents: application.documents,
      })
    );
    byAgent.set(userId, entry);
  }

  return Array.from(byAgent.values());
}

export async function runPendingWorkReminders(
  config: ReminderConfig,
  dryRun: boolean
): Promise<ReminderRuleResult> {
  const result = emptyResult("PENDING_WORK");
  const now = new Date();
  const agents = await collectPendingWork(config);
  result.candidates = agents.length;
  if (!agents.length) return result;

  const history = await loadHistory("PENDING_WORK", agents.map((entry) => entry.agentUserId));

  for (const entry of agents.slice(0, config.perRunCap)) {
    const oldest = entry.items.reduce(
      (min, item) => (item.updatedAt < min ? item.updatedAt : min),
      entry.items[0].updatedAt
    );
    const dedupeKey = dailyDedupeKey(now);
    const decision = decideSend({
      now,
      eligibleSince: oldest,
      history: history.get(entry.agentUserId) ?? { attempts: 0, lastSentAt: null },
      startDays: config.pendingDays,
      repeatDays: config.pendingRepeatDays,
      maxAttempts: config.pendingMaxAttempts,
    });
    if (!decision.shouldSend) {
      result.skipped += 1;
      result.details.push({
        userId: entry.agentUserId,
        email: entry.agentEmail,
        outcome: "SKIPPED",
        reason: decision.reason,
      });
      continue;
    }

    if (dryRun) {
      result.details.push({
        userId: entry.agentUserId,
        email: entry.agentEmail,
        outcome: "DRY_RUN",
        reason: `${entry.items.length} pending case(s)`,
      });
      continue;
    }

    try {
      if (!(await claimReminder(entry.agentUserId, "PENDING_WORK", dedupeKey))) {
        result.skipped += 1;
        continue;
      }
      const applicationId = firstPendingUpload(entry.items)?.id;
      await queueWhatsAppUpdate({
        event: "PENDING_WORK", key: dedupeKey, userId: entry.agentUserId,
        path: agentDocumentUploadPath(applicationId),
        applicationId,
      }).catch(() => console.error("Could not queue WhatsApp reminder", "PENDING_WORK"));
      await sendPendingWorkReminderEmail({
        to: entry.agentEmail,
        firstName: entry.agentFirstName,
        companyName: entry.companyName,
        applications: entry.items.slice(0, config.inboxMessageLimit),
        totalCount: entry.items.length,
        shownCount: Math.min(entry.items.length, config.inboxMessageLimit),
      });
      await recordReminder({
        userId: entry.agentUserId,
        rule: "PENDING_WORK",
        dedupeKey,
        status: "SENT",
      });
      await notifyInApp(
        entry.agentUserId,
        PENDING_WORK_REMINDER_TITLE,
        `${entry.items.length} application${entry.items.length === 1 ? "" : "s"} still need forms or documents before processing can continue.`,
        applicationId
      );
      result.sent += 1;
      result.details.push({ userId: entry.agentUserId, email: entry.agentEmail, outcome: "SENT" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      await recordReminder({
        userId: entry.agentUserId,
        rule: "PENDING_WORK",
        dedupeKey,
        status: "FAILED",
        error: message,
      }).catch(() => undefined);
      result.failed += 1;
      result.details.push({
        userId: entry.agentUserId,
        email: entry.agentEmail,
        outcome: "FAILED",
        error: message,
      });
    }
  }

  return result;
}

export async function runReminders(options: {
  rule?: ReminderRule | "all";
  dryRun?: boolean;
}): Promise<ReminderRunSummary> {
  const config = getReminderConfig();
  const dryRun = options.dryRun ?? isReminderDryRun();
  const startedAt = new Date().toISOString();
  const rule = options.rule ?? "all";
  const results: ReminderRuleResult[] = [];

  if (rule === "all" || rule === "KYC_INCOMPLETE") {
    results.push(await runKycReminders(config, dryRun));
  }
  if (rule === "all" || rule === "INACTIVE") {
    results.push(await runInactiveReminders(config, dryRun));
  }
  if (rule === "all" || rule === "PENDING_WORK") {
    results.push(await runPendingWorkReminders(config, dryRun));
  }

  return { startedAt, finishedAt: new Date().toISOString(), dryRun, results };
}
