import { queueWhatsAppUpdate } from "@/lib/whatsapp/queue";
import { prisma } from "@/lib/prisma";
import { createNotifications } from "@/lib/notifications";
import { VISA_CONFIGS } from "@/lib/visaConfig";
import { resolveFlow } from "@/lib/applicationFlow";
import { tryNormalizeVisaConfig } from "@/lib/visaConfigSchema";
import { firstPendingUpload, pendingWorkAction, PENDING_WORK_REMINDER_TITLE } from "./links";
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
  isAgentProfileComplete,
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

async function loadHistory(rule: ReminderRule, eligibleSince: Map<string, Date>): Promise<HistoryMap> {
  const map: HistoryMap = new Map();
  if (!eligibleSince.size) return map;
  const oldest = Array.from(eligibleSince.values()).reduce((first, date) => date < first ? date : first);

  const logs = await prisma.reminderLog.findMany({
    where: {
      rule, userId: { in: [...eligibleSince.keys()] }, channel: "EMAIL",
      status: { in: ["SENT", "CLAIMED", "FAILED"] },
      createdAt: { gte: oldest },
    },
    select: { userId: true, createdAt: true, status: true },
    orderBy: { createdAt: "desc" },
  });

  for (const log of logs) {
    const since = eligibleSince.get(log.userId);
    if (!since || log.createdAt < since) continue;
    const current = map.get(log.userId) ?? { attempts: 0, lastSentAt: null };
    if (log.status !== "FAILED") current.attempts += 1;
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
      createdAt: { lte: cutoff },
      OR: [{ agent: { is: { status: "PENDING" } } }, { agent: null }],
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      createdAt: true,
      emailVerified: true,
      agent: {
        select: {
          companyName: true,
          address: true,
          businessRegistrationNo: true,
          taxId: true,
          documents: { select: { type: true, status: true, fileUrl: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  result.candidates = users.length;
  if (!users.length) return result;

  const history = await loadHistory("KYC_INCOMPLETE", new Map(users.map((user) => [user.id, user.createdAt])));
  const dedupeKey = dailyDedupeKey(now);

  let processed = 0;
  for (const user of users) {
    const documentTypes = (user.agent?.documents ?? []).filter((doc) =>
      doc.fileUrl && (doc.status === "UPLOADED" || doc.status === "VERIFIED")
    ).map((doc) => doc.type);
    if (user.emailVerified && isAgentKycComplete(user.agent, documentTypes)) {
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

    if (processed++ >= config.perRunCap) break;
    if (dryRun) {
      result.details.push({ userId: user.id, email: user.email, outcome: "DRY_RUN", reason: "KYC_INCOMPLETE" });
      continue;
    }

    try {
      if (!(await claimReminder(user.id, "KYC_INCOMPLETE", dedupeKey))) {
        result.skipped += 1;
        continue;
      }
      const path = isAgentProfileComplete(user.agent) ? "/portal/agent/upload-documents/self" : "/portal/agent/complete-profile";
      await queueWhatsAppUpdate({
        event: "KYC_INCOMPLETE", key: dedupeKey, userId: user.id,
        path,

      }).catch(() => console.error("Could not queue WhatsApp reminder", "KYC_INCOMPLETE"));
      await sendKycReminderEmail({
        to: user.email,
        firstName: user.firstName,
        profile: user.agent,
        documentTypes,
        emailVerified: Boolean(user.emailVerified),
        path,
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
  const cutoff = new Date(now.getTime() - config.inactiveDays * 86_400_000);

  const users = await prisma.user.findMany({
    where: {
      role: "AGENT",
      suspended: false,
      emailVerified: { not: null },
      agent: { is: { status: { not: "REJECTED" } } },
      createdAt: { lte: cutoff },
      OR: [{ activity: null }, { activity: { is: { lastLoginAt: { lte: cutoff } } } }],
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      createdAt: true,
      activity: { select: { lastLoginAt: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  result.candidates = users.length;
  if (!users.length) return result;

  const history = await loadHistory("INACTIVE", new Map(users.map((user) => [user.id, user.activity?.lastLoginAt ?? user.createdAt])));
  const dedupeKey = dailyDedupeKey(now);

  let processed = 0;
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

    if (processed++ >= config.perRunCap) break;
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

async function collectPendingWork(config: ReminderConfig, now: Date): Promise<AgentPendingWork[]> {
  const cutoff = new Date(now.getTime() - config.pendingDays * 86_400_000);
  const recipient = { role: "AGENT", suspended: false, emailVerified: { not: null } } as const;
  const recipientFields = { id: true, email: true, firstName: true } as const;
  const [applications, assignments] = await Promise.all([
    prisma.application.findMany({
      where: {
        status: { in: ["PENDING", "UNDER_REVIEW", "REQUIRES_INFO"] },
        updatedAt: { lte: cutoff },
        agent: { user: recipient },
      },
      select: {
        id: true, destinationCountry: true, status: true, updatedAt: true, formData: true, visaConfigKey: true,
        agent: { select: { companyName: true, user: { select: recipientFields } } },
        documents: { select: { documentId: true, status: true, fileUrl: true, updatedAt: true } },
      },
      orderBy: { updatedAt: "asc" },
    }),
    prisma.applicationAssignment.findMany({
      where: { revokedAt: null, createdAt: { lte: cutoff }, assignee: recipient },
      select: {
        createdAt: true,
        assignee: { select: { ...recipientFields, agent: { select: { companyName: true } } } },
        application: { select: { id: true, destinationCountry: true, status: true } },
        updates: { select: { status: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1 },
      },
    }),
  ]);

  const configKeys = [...new Set(applications.map((application) => application.visaConfigKey))];
  const overrides = configKeys.length ? await prisma.visaConfigOverride.findMany({
    where: { configKey: { in: configKeys }, status: "PUBLISHED" },
    select: { configKey: true, config: true },
  }) : [];
  const published = new Map(overrides.map(({ configKey, config }) => [configKey, tryNormalizeVisaConfig(config)]));
  const requiredByConfig = new Map(configKeys.map((key) => {
    const visa = published.get(key) ?? VISA_CONFIGS[key];
    return [key, visa && resolveFlow(visa).requiresDocuments
      ? visa.documentsRequired.filter((doc) => doc.required).map((doc) => doc.id)
      : []] as const;
  }));

  const byAgent = new Map<string, AgentPendingWork>();
  function addCase(user: { id: string; email: string; firstName: string }, companyName: string | null, application: PendingApplicationSummary) {
    const existing = byAgent.get(user.id);
    if (existing) existing.items.push(application);
    else byAgent.set(user.id, {
      agentUserId: user.id, agentEmail: user.email, agentFirstName: user.firstName,
      companyName, items: [application],
    });
  }

  for (const application of applications) {
    if (!application.agent) continue;
    const updatedAt = application.documents.reduce(
      (latest, doc) => doc.updatedAt > latest ? doc.updatedAt : latest, application.updatedAt
    );
    if (updatedAt > cutoff) continue;
    const summary = summarizePendingApplication({
      ...application, updatedAt, reference: application.id,
      requiredDocumentIds: requiredByConfig.get(application.visaConfigKey),
    });
    if (summary.formNotSubmitted || summary.missingDocuments || summary.actionRequested) {
      addCase(application.agent.user, application.agent.companyName, summary);
    }
  }

  for (const assignment of assignments) {
    const latest = assignment.updates[0];
    const updatedAt = latest?.createdAt ?? assignment.createdAt;
    if (!assignment.assignee || latest?.status === "COMPLETED" || updatedAt > cutoff) continue;
    // An agent may already have upload work on the same case. Keep the assigned action as a separate portal link.
    const alreadyListed = byAgent.get(assignment.assignee.id)?.items.some(
      (item) => item.assignmentOnly && item.id === assignment.application.id
    );
    if (alreadyListed) continue;
    addCase(assignment.assignee, assignment.assignee.agent?.companyName ?? null, {
      ...assignment.application, reference: assignment.application.id, updatedAt,
      missingDocuments: 0, formNotSubmitted: false, actionRequested: true, assignmentOnly: true,
    });
  }

  return Array.from(byAgent.values(), (entry) => ({
    ...entry,
    items: entry.items.sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime()),
  })).sort((a, b) => a.items[0].updatedAt.getTime() - b.items[0].updatedAt.getTime());
}

export async function runPendingWorkReminders(
  config: ReminderConfig,
  dryRun: boolean
): Promise<ReminderRuleResult> {
  const result = emptyResult("PENDING_WORK");
  const now = new Date();
  const agents = await collectPendingWork(config, now);
  result.candidates = agents.length;
  if (!agents.length) return result;

  const history = await loadHistory("PENDING_WORK", new Map(agents.map((entry) => [entry.agentUserId, entry.items[0].updatedAt])));
  const dedupeKey = dailyDedupeKey(now);

  let processed = 0;
  for (const entry of agents) {
    const oldest = entry.items[0].updatedAt;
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

    if (processed++ >= config.perRunCap) break;
    if (dryRun) {
      result.details.push({
        userId: entry.agentUserId,
        email: entry.agentEmail,
        outcome: "DRY_RUN",
        reason: `${entry.items.length} pending item(s)`,
      });
      continue;
    }

    try {
      if (!(await claimReminder(entry.agentUserId, "PENDING_WORK", dedupeKey))) {
        result.skipped += 1;
        continue;
      }
      const primary = firstPendingUpload(entry.items);
      const applicationId = primary?.assignmentOnly ? undefined : primary?.id;
      await queueWhatsAppUpdate({
        event: "PENDING_WORK", key: dedupeKey, userId: entry.agentUserId,
        path: pendingWorkAction(primary).path,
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
      if (primary?.missingDocuments) await notifyInApp(
        entry.agentUserId,
        PENDING_WORK_REMINDER_TITLE,
        `${entry.items.length} application${entry.items.length === 1 ? "" : "s"} still need forms, documents or follow-up before processing can continue.`,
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
