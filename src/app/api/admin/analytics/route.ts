import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { summarizeAgentFunnel, type AgentFunnelConfig, type AgentFunnelStage } from "@/lib/analytics/agentFunnel";
import { agentCancellationEvent, agentFunnelEvent, summarizeAgentActivity } from "@/lib/analytics/agentFunnelEvents";
import { resolveFlow } from "@/lib/applicationFlow";
import type { VisaConfig } from "@/types/visa";
import { countryDisplayName, getCountryFlag } from "@/lib/analytics/geo";
import {
  humanizeKey,
  pageLabel,
  trafficCategoryForPath,
  trafficSource,
} from "@/lib/analytics/labels";
import type {
  AgentProgress,
  AnalyticsPeriod,
  AnalyticsResponse,
  CityRow,
  Comparison,
  CountryRow,
  DataQuality,
  Insight,
  Journey,
  JourneyStage,
  KpiMetric,
  PageRow,
  RecentVisit,
  SourceRow,
  TechRow,
  TrafficScope,
  TrendGranularity,
  TrendPoint,
} from "@/lib/analytics/types";
import { VISA_CONFIGS } from "@/lib/visaConfig";
import { normalizeVisaConfig } from "@/lib/visaConfigSchema";

export const dynamic = "force-dynamic";

const PERIODS: Record<AnalyticsPeriod, { label: string; days: number | null }> = {
  today: { label: "Today", days: 1 },
  "7d": { label: "Last 7 days", days: 7 },
  "30d": { label: "Last 30 days", days: 30 },
  "90d": { label: "Last 90 days", days: 90 },
  all: { label: "All time", days: null },
};

const TRAFFIC_LABELS: Record<TrafficScope, string> = {
  business: "Business traffic",
  public: "Public website",
  portal: "Authenticated portal",
  all: "All recorded traffic",
  local: "Local development",
};

const SESSION_GAP_MINUTES = 30;
const REGISTRATION_STEPS = [
  "register_started",
  "register_completed",
  "otp_verified",
  "agent_profile_completed",
] as const;

const REGISTRATION_LABELS: Record<(typeof REGISTRATION_STEPS)[number], string> = {
  register_started: "Started registration",
  register_completed: "Accounts successfully created",
  otp_verified: "Email verified",
  agent_profile_completed: "Agent profile completed (agent track)",
};

type VisitFilterInput = {
  start?: Date | null;
  end?: Date;
  traffic: TrafficScope;
  countryCode?: string | null;
};

type ApplicationCohortRow = {
  createdAt: Date;
  formData: unknown;
  documents: Array<{ status: string; fileUrl: string | null; updatedAt: Date }>;
  payments: Array<{ status: string; createdAt: Date }>;
};

function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 86_400_000);
}

function startOfUtcDay(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function resolveRange(period: AnalyticsPeriod, now: Date) {
  const today = startOfUtcDay(now);
  if (period === "today") {
    return {
      start: today,
      end: now,
      previousStart: addDays(today, -1),
      previousEnd: today,
      comparisonLabel: "yesterday",
    };
  }
  const days = PERIODS[period].days;
  if (!days) {
    return {
      start: null,
      end: now,
      previousStart: null,
      previousEnd: null,
      comparisonLabel: null,
    };
  }
  const start = addDays(today, -(days - 1));
  return {
    start,
    end: now,
    previousStart: addDays(start, -days),
    previousEnd: start,
    comparisonLabel: `previous ${days} days`,
  };
}

function parsePeriod(value: string | null): AnalyticsPeriod {
  return value && value in PERIODS ? (value as AnalyticsPeriod) : "30d";
}

function parseTraffic(value: string | null): TrafficScope {
  const allowed: TrafficScope[] = ["business", "public", "portal", "all", "local"];
  return value && allowed.includes(value as TrafficScope) ? (value as TrafficScope) : "business";
}

function parseCountry(value: string | null): string | null {
  if (!value) return null;
  const upper = value.trim().toUpperCase();
  if (upper === "DEV" || upper === "XX") return upper;
  return /^[A-Z]{2}$/.test(upper) ? upper : null;
}

function visitorKey(alias = "v") {
  return Prisma.sql`COALESCE(NULLIF(${Prisma.raw(`${alias}."visitorId"`)}, 'anon'), 'anon:' || ${Prisma.raw(`${alias}.id`)})`;
}

function visitConditions(input: VisitFilterInput, includeCountry = true) {
  const conditions: Prisma.Sql[] = [];
  if (input.start) conditions.push(Prisma.sql`v."createdAt" >= ${input.start}`);
  if (input.end) conditions.push(Prisma.sql`v."createdAt" < ${input.end}`);

  if (input.traffic === "public") {
    conditions.push(Prisma.sql`v."path" NOT LIKE '/portal%'`);
    conditions.push(Prisma.sql`(v."countryCode" IS NULL OR v."countryCode" <> 'DEV')`);
  } else if (input.traffic === "portal") {
    conditions.push(Prisma.sql`v."path" LIKE '/portal%'`);
    conditions.push(Prisma.sql`(v."countryCode" IS NULL OR v."countryCode" <> 'DEV')`);
  } else if (input.traffic === "business") {
    conditions.push(Prisma.sql`(v."countryCode" IS NULL OR v."countryCode" <> 'DEV')`);
  } else if (input.traffic === "local") {
    conditions.push(Prisma.sql`v."countryCode" = 'DEV'`);
  }

  if (includeCountry && input.countryCode) {
    conditions.push(Prisma.sql`v."countryCode" = ${input.countryCode}`);
  }

  return conditions;
}

function visitFilterSql(input: VisitFilterInput, includeCountry = true) {
  const conditions = visitConditions(input, includeCountry);
  if (!conditions.length) return Prisma.empty;
  return Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`;
}

function visitWhere(input: VisitFilterInput): Prisma.WebVisitWhereInput {
  const where: Prisma.WebVisitWhereInput = {};
  if (input.start || input.end) {
    where.createdAt = {
      ...(input.start ? { gte: input.start } : {}),
      ...(input.end ? { lt: input.end } : {}),
    };
  }

  const excludeLocal: Prisma.WebVisitWhereInput = {
    OR: [{ countryCode: null }, { countryCode: { not: "DEV" } }],
  };

  if (input.traffic === "public") {
    where.NOT = { path: { startsWith: "/portal" } };
    Object.assign(where, excludeLocal);
  } else if (input.traffic === "portal") {
    where.path = { startsWith: "/portal" };
    Object.assign(where, excludeLocal);
  } else if (input.traffic === "business") {
    Object.assign(where, excludeLocal);
  } else if (input.traffic === "local") {
    where.countryCode = "DEV";
  }

  if (input.countryCode) where.countryCode = input.countryCode;
  return where;
}

function displayLocation(code: string | null, name: string | null): string {
  if (code === "XX" || (!code && !name)) return "Location unavailable";
  if (code === "DEV") return "Local development";
  return countryDisplayName(code, name) ?? "Location unavailable";
}

function percent(part: number, total: number) {
  return total > 0 ? (part / total) * 100 : 0;
}

function ratio(value: number, total: number): number | null {
  return total > 0 ? value / total : null;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return Math.round(
    sorted.length % 2 === 0
      ? (sorted[middle - 1] + sorted[middle]) / 2
      : sorted[middle]
  );
}

function comparison(current: number | null, previous: number | null, period: AnalyticsPeriod): Comparison {
  if (period === "all" || previous === null || current === null) {
    return { available: false, previous, changePercent: null };
  }
  if (previous === 0) {
    return { available: false, previous, changePercent: null };
  }
  return {
    available: true,
    previous,
    changePercent: ((current - previous) / previous) * 100,
  };
}

function bucketKey(date: Date, granularity: TrendGranularity) {
  if (granularity === "hour") return date.toISOString().slice(0, 13) + ":00";
  if (granularity === "month") return date.toISOString().slice(0, 7);
  return date.toISOString().slice(0, 10);
}

function floorUtc(date: Date, granularity: TrendGranularity) {
  if (granularity === "hour") {
    return new Date(Date.UTC(
      date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours()
    ));
  }
  if (granularity === "month") {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  }
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function nextBucket(date: Date, granularity: TrendGranularity) {
  if (granularity === "hour") return new Date(date.getTime() + 3_600_000);
  if (granularity === "month") {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
  }
  return new Date(date.getTime() + 86_400_000);
}

function bucketKeys(start: Date, end: Date, granularity: TrendGranularity) {
  const keys: string[] = [];
  let cursor = floorUtc(start, granularity);
  const cap = granularity === "hour" ? 240 : granularity === "day" ? 400 : 120;
  while (cursor <= end && keys.length < cap) {
    keys.push(bucketKey(cursor, granularity));
    cursor = nextBucket(cursor, granularity);
  }
  return keys;
}

async function visitMetrics(input: VisitFilterInput) {
  const filter = visitFilterSql(input);
  const [totals] = await prisma.$queryRaw<Array<{ views: number; visitors: number }>>(Prisma.sql`
    SELECT count(*)::int AS views,
           count(DISTINCT ${visitorKey()})::int AS visitors
    FROM "WebVisit" v
    ${filter}
  `);

  const [sessions] = await prisma.$queryRaw<Array<{
    sessions: number;
    engaged: number;
    avg_seconds: number | null;
  }>>(Prisma.sql`
    WITH ordered AS (
      SELECT ${visitorKey()} AS visitor_key, v."createdAt",
             LAG(v."createdAt") OVER (PARTITION BY ${visitorKey()} ORDER BY v."createdAt") AS prev_at
      FROM "WebVisit" v
      ${filter}
    ),
    flagged AS (
      SELECT visitor_key, "createdAt",
             CASE WHEN prev_at IS NULL
                    OR "createdAt" - prev_at > interval '${Prisma.raw(String(SESSION_GAP_MINUTES))} minutes'
                  THEN 1 ELSE 0 END AS is_new
      FROM ordered
    ),
    sessions AS (
      SELECT visitor_key, "createdAt",
             SUM(is_new) OVER (PARTITION BY visitor_key ORDER BY "createdAt") AS session_no
      FROM flagged
    ),
    bounds AS (
      SELECT visitor_key, session_no,
             min("createdAt") AS first_at,
             max("createdAt") AS last_at,
             count(*)::int AS views
      FROM sessions
      GROUP BY 1, 2
    )
    SELECT count(*)::int AS sessions,
           count(*) FILTER (WHERE views > 1)::int AS engaged,
           avg(extract(epoch FROM (last_at - first_at))) FILTER (WHERE views > 1)::float AS avg_seconds
    FROM bounds
  `);

  return {
    pageViews: Number(totals?.views ?? 0),
    uniqueVisitors: Number(totals?.visitors ?? 0),
    sessions: Number(sessions?.sessions ?? 0),
    avgSessionSeconds:
      sessions?.engaged && sessions.avg_seconds !== null
        ? Number(sessions.avg_seconds)
        : null,
  };
}

function appSubmittedAt(formData: unknown): Date | null {
  if (!formData || typeof formData !== "object") return null;
  const raw = (formData as Record<string, unknown>).__submittedAt;
  if (typeof raw !== "string" || !raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function applicationJourney(applications: ApplicationCohortRow[]): Journey {
  const started = applications.length;
  const documentsReached: number[] = [];
  const submittedReached: number[] = [];
  const paymentReached: number[] = [];
  const documentDeltas: number[] = [];
  const submittedDeltas: number[] = [];
  const paymentDeltas: number[] = [];

  for (const application of applications) {
    const created = application.createdAt.getTime();

    const uploaded = application.documents
      .filter((document) =>
        Boolean(document.fileUrl) || ["UPLOADED", "VERIFIED"].includes(document.status)
      )
      .map((document) => document.updatedAt.getTime())
      .sort((a, b) => a - b)[0];
    if (uploaded !== undefined) {
      documentsReached.push(application.createdAt.getTime());
      documentDeltas.push((uploaded - created) / 1000);
    }

    const submitted = appSubmittedAt(application.formData);
    if (submitted) {
      submittedReached.push(application.createdAt.getTime());
      submittedDeltas.push((submitted.getTime() - created) / 1000);
    }

    const paid = application.payments
      .filter((payment) => payment.status === "COMPLETED")
      .map((payment) => payment.createdAt.getTime())
      .sort((a, b) => a - b)[0];
    if (paid !== undefined) {
      paymentReached.push(application.createdAt.getTime());
      paymentDeltas.push((paid - created) / 1000);
    }
  }

  const values = [started, documentsReached.length, submittedReached.length, paymentReached.length];
  const labels = [
    "Applications started",
    "Documents uploaded",
    "Application submitted",
    "Payment completed (where applicable)",
  ];
  const keys = ["application_started", "documents_uploaded", "application_submitted", "payment_completed"];
  const deltas = [null, documentDeltas, submittedDeltas, paymentDeltas];
  const paymentAttempted = applications.filter((application) => application.payments.length > 0).length;
  const applicableCounts = [null, started, documentsReached.length, paymentAttempted];
  const applicableLabels = [
    null,
    "applications started",
    "applications with documents",
    "applications with a payment record",
  ];

  const stages: JourneyStage[] = values.map((reached, index) => {
    const applicable = applicableCounts[index];
    const conversion = applicable === null ? null : ratio(reached, applicable);
    return {
      key: keys[index],
      label: labels[index],
      reached,
      applicable,
      applicableLabel: applicableLabels[index],
      conversionFromPrevious: conversion,
      dropOffFromPrevious: conversion === null ? null : 1 - conversion,
      dropOffCount: applicable === null ? 0 : Math.max(0, applicable - reached),
      medianSecondsFromPrevious: median((deltas[index] ?? []) as number[]),
    };
  });

  const completed = submittedReached.length;
  return {
    key: "application",
    title: "Application journey",
    description: "Applications started in the selected period, followed through documents, submission and payment.",
    population: started,
    completed,
    completionRate: ratio(completed, started),
    stages,
    note: "Uses the same application cohort at every stage; payment is measured only against applications with a payment record. The Applications submitted KPI counts submissions by date and can include applications started earlier.",
    available: started > 0,
  };
}

function registrationJourney(
  events: Array<{
    name: string;
    sessionId: string;
    visitorId: string | null;
    userId: string | null;
    createdAt: Date;
  }>
): Journey {
  const firstByStep = new Map<string, Map<string, number>>();
  for (const step of REGISTRATION_STEPS) firstByStep.set(step, new Map());

  for (const event of events) {
    const store = firstByStep.get(event.name);
    if (!store) continue;
    const journeyKey = event.userId || event.visitorId || event.sessionId;
    const time = event.createdAt.getTime();
    if (!store.has(journeyKey)) store.set(journeyKey, time);
  }

  let previous: Map<string, number> | undefined;
  let previousLabel: string | null = null;
  const stages: JourneyStage[] = REGISTRATION_STEPS.map((step) => {
    const candidates = firstByStep.get(step)!;
    const reached = new Map<string, number>();
    const deltas: number[] = [];

    for (const [key, time] of candidates.entries()) {
      const earlier = previous?.get(key);
      if (!previous || (earlier !== undefined && time >= earlier)) {
        reached.set(key, time);
        if (earlier !== undefined) deltas.push((time - earlier) / 1000);
      }
    }

    const applicable = previous ? previous.size : null;
    const conversion = applicable ? reached.size / applicable : null;
    const stage: JourneyStage = {
      key: step,
      label: REGISTRATION_LABELS[step],
      reached: reached.size,
      applicable,
      applicableLabel: previousLabel,
      conversionFromPrevious: conversion,
      dropOffFromPrevious: conversion === null ? null : 1 - conversion,
      dropOffCount: applicable === null ? 0 : Math.max(0, applicable - reached.size),
      medianSecondsFromPrevious: median(deltas),
    };
    previous = reached;
    previousLabel = REGISTRATION_LABELS[step];
    return stage;
  });

  const population = stages[0]?.reached ?? 0;
  const completed = stages[2]?.reached ?? 0;
  return {
    key: "registration",
    title: "Registration journey",
    description: "Tracked visitor journeys from opening registration to creating and verifying an account.",
    population,
    completed,
    completionRate: ratio(completed, population),
    stages,
    note: "Built from tracked visitor journeys. The Registrations KPI counts database accounts created in the period, so the two can differ when event tracking was unavailable (for example historical sign-ups).",
    available: population > 0,
  };
}

function biggestDropOff(journey: Journey) {
  if (!journey.available) return null;
  let worst: JourneyStage | null = null;
  for (const stage of journey.stages.slice(1)) {
    if (stage.key === "payment_completed") continue;
    if (stage.dropOffFromPrevious === null) continue;
    if (!worst || stage.dropOffFromPrevious > (worst.dropOffFromPrevious ?? 0)) worst = stage;
  }
  if (!worst || worst.dropOffFromPrevious === null) return null;
  return {
    stageKey: worst.key,
    label: worst.label,
    count: worst.dropOffCount,
    percent: worst.dropOffFromPrevious,
  };
}

function buildInsights(input: {
  totalVisits: number;
  devices: TechRow[];
  sources: SourceRow[];
  pages: PageRow[];
  unknownShare: number;
  unknownLocation: number;
  localExcluded: number;
  registration: Journey;
  application: Journey;
  agent: AgentProgress;
}): Insight[] {
  const insights: Insight[] = [];
  const sample = input.totalVisits >= 20;

  if (sample && input.devices[0] && input.devices[0].percentage >= 50) {
    insights.push({
      tone: "info",
      title: `Most visitors use ${input.devices[0].name.toLowerCase()} devices`,
      detail: `${input.devices[0].percentage.toFixed(0)}% of recorded visits in this period came from ${input.devices[0].name.toLowerCase()} devices.`,
    });
  }

  if (sample) {
    const lead = input.sources.find((source) => source.key !== "direct" && source.key !== "internal");
    if (lead) {
      insights.push({
        tone: "info",
        title: `${lead.label} is the leading acquisition source`,
        detail: `${lead.visits.toLocaleString()} visits (${lead.percentage.toFixed(0)}% of traffic) came from ${lead.label}.`,
      });
    }
  }

  if (sample && input.pages[0]) {
    insights.push({
      tone: "info",
      title: `${input.pages[0].label} receives the most page views`,
      detail: `${input.pages[0].visits.toLocaleString()} page views (${input.pages[0].percentage.toFixed(0)}% of the period) were recorded on ${input.pages[0].label}.`,
    });
  }

  if (sample && input.unknownShare >= 0.2) {
    insights.push({
      tone: "warning",
      title: "Location is unavailable for part of the traffic",
      detail: `${input.unknownLocation.toLocaleString()} visits (${(input.unknownShare * 100).toFixed(0)}%) have no reliable country. Historical rows recorded before the edge geo fix will remain unknown; new traffic uses Netlify, Vercel and Cloudflare headers.`,
    });
  }

  if (input.registration.available && input.registration.population >= 5) {
    const rate = input.registration.completionRate ?? 0;
    if (rate < 0.8) {
      const dropped = Math.max(0, input.registration.population - input.registration.completed);
      insights.push({
        tone: "warning",
        title: "Registration journeys are not always completed",
        detail: `${dropped} of ${input.registration.population} tracked visitors did not verify an account (${(rate * 100).toFixed(0)}% completed).`,
      });
    } else {
      insights.push({
        tone: "positive",
        title: "Registration completion is healthy",
        detail: `${(rate * 100).toFixed(0)}% of tracked registration journeys reached email verification.`,
      });
    }
  }

  if (input.application.available && input.application.population >= 5) {
    const documentsStage = input.application.stages.find((stage) => stage.key === "documents_uploaded");
    if (documentsStage && (documentsStage.dropOffFromPrevious ?? 0) >= 0.2) {
      insights.push({
        tone: "warning",
        title: "Applications stall during document submission",
        detail: `${documentsStage.dropOffCount} of ${input.application.stages[0].reached} applications did not upload any documents in this cohort.`,
      });
    }
  }

  if (input.localExcluded > 0) {
    insights.push({
      tone: "info",
      title: "Local development traffic is excluded",
      detail: `${input.localExcluded.toLocaleString()} local/test visits were removed from business totals. Change the traffic filter to inspect them.`,
    });
  }

  const worstAgentStep = input.agent.cohorts.flatMap((cohort) =>
    cohort.steps.map((step) => ({ flow: cohort.name, ...step }))
  ).sort((a, b) => b.stalled - a.stalled)[0];
  if (worstAgentStep?.stalled) {
    insights.push({
      tone: "warning",
      title: "Agent applications are stalled",
      detail: `${worstAgentStep.stalled} applications in ${worstAgentStep.flow} are stalled at ${worstAgentStep.label}.`,
    });
  }

  if (!insights.length) {
    insights.push({
      tone: "info",
      title: "Not enough activity for confident conclusions yet",
      detail:
        input.totalVisits === 0
          ? "No visits were recorded for the selected filters. The dashboard will populate as traffic arrives."
          : `Only ${input.totalVisits} visits were recorded for these filters. Insights appear once there is a larger sample.`,
    });
  }

  return insights.slice(0, 6);
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
    if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

    const { searchParams } = new URL(req.url);
    const period = parsePeriod(searchParams.get("period") ?? searchParams.get("days"));
    const traffic = parseTraffic(searchParams.get("traffic"));
    const countryCode = parseCountry(searchParams.get("country"));
    const now = new Date();
    const range = resolveRange(period, now);

    const currentInput: VisitFilterInput = {
      start: range.start,
      end: range.end,
      traffic,
      countryCode,
    };
    const previousInput: VisitFilterInput | null = range.previousStart && range.previousEnd
      ? {
          start: range.previousStart,
          end: range.previousEnd,
          traffic,
          countryCode,
        }
      : null;

    const [visitsSince, eventsSince] = await Promise.all([
      prisma.webVisit.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
      prisma.analyticsEvent.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    ]);

    const trendStart = range.start ?? visitsSince?.createdAt ?? addDays(now, -30);
    const granularity: TrendGranularity =
      period === "today" ? "hour" : period === "all" ? "month" : "day";

    const truncVisit =
      granularity === "hour"
        ? Prisma.sql`date_trunc('hour', v."createdAt")`
        : granularity === "month"
          ? Prisma.sql`date_trunc('month', v."createdAt")`
          : Prisma.sql`date_trunc('day', v."createdAt")`;
    const truncSession =
      granularity === "hour"
        ? Prisma.sql`date_trunc('hour', first_at)`
        : granularity === "month"
          ? Prisma.sql`date_trunc('month', first_at)`
          : Prisma.sql`date_trunc('day', first_at)`;
    const bucketFormat =
      granularity === "hour"
        ? 'YYYY-MM-DD"T"HH24:00'
        : granularity === "month"
          ? "YYYY-MM"
          : "YYYY-MM-DD";

    const currentFilter = visitFilterSql(currentInput);
    const filterForOptions = visitFilterSql({ ...currentInput, countryCode: null }, false);

    const [
      currentMetrics,
      previousMetrics,
      registrations,
      previousRegistrations,
      applicationsSubmitted,
      previousApplicationsSubmitted,
      filterCountryRows,
      countryRows,
      cityRows,
      pageRows,
      referrerRows,
      deviceRows,
      browserRows,
      osRows,
      recentRows,
      trendViewRows,
      trendSessionRows,
      registrationEvents,
      currentCohort,
      previousCohort,
      agentApplications,
      agentEvents,
      overrideRows,
      totalRecorded,
      localExcluded,
      unknownLocation,
    ] = await Promise.all([
      visitMetrics(currentInput),
      previousInput ? visitMetrics(previousInput) : Promise.resolve(null),
      prisma.user.count({
        where: {
          role: { in: ["APPLICANT", "AGENT"] },
          ...(range.start ? { createdAt: { gte: range.start, lt: range.end } } : {}),
        },
      }),
      previousInput
        ? prisma.user.count({
            where: { role: { in: ["APPLICANT", "AGENT"] }, createdAt: { gte: previousInput.start!, lt: previousInput.end! } },
          })
        : Promise.resolve(null),
      (async () => {
        const submitted = Prisma.sql`CASE WHEN "formData"->>'__submittedAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' THEN ("formData"->>'__submittedAt')::timestamptz ELSE NULL END`;
        const conditions = [Prisma.sql`${submitted} IS NOT NULL`];
        if (range.start) conditions.push(Prisma.sql`${submitted} >= ${range.start}`);
        conditions.push(Prisma.sql`${submitted} < ${range.end}`);
        const [row] = await prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
          SELECT count(*)::int AS count FROM "Application"
          WHERE ${Prisma.join(conditions, " AND ")}
        `);
        return Number(row?.count ?? 0);
      })(),
      (async () => {
        if (!previousInput) return null;
        const submitted = Prisma.sql`CASE WHEN "formData"->>'__submittedAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' THEN ("formData"->>'__submittedAt')::timestamptz ELSE NULL END`;
        const [row] = await prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
          SELECT count(*)::int AS count FROM "Application"
          WHERE ${submitted} >= ${previousInput.start!} AND ${submitted} < ${previousInput.end!}
        `);
        return Number(row?.count ?? 0);
      })(),
      prisma.$queryRaw<Array<{ country: string | null; countryCode: string | null; visits: number }>>(Prisma.sql`
        SELECT v."country", v."countryCode", count(*)::int AS visits
        FROM "WebVisit" v
        ${filterForOptions}
        GROUP BY 1, 2
        ORDER BY visits DESC
        LIMIT 50
      `),
      prisma.$queryRaw<Array<{ country: string | null; countryCode: string | null; visits: number; visitors: number }>>(Prisma.sql`
        SELECT v."country", v."countryCode", count(*)::int AS visits,
               count(DISTINCT ${visitorKey()})::int AS visitors
        FROM "WebVisit" v
        ${currentFilter}
        GROUP BY 1, 2
        ORDER BY visits DESC
        LIMIT 25
      `),
      prisma.$queryRaw<Array<{ city: string; country: string | null; countryCode: string | null; visits: number }>>(Prisma.sql`
        SELECT v."city", v."country", v."countryCode", count(*)::int AS visits
        FROM "WebVisit" v
        ${currentFilter}
        ${visitConditions(currentInput).length ? Prisma.sql`AND` : Prisma.sql`WHERE`} v."city" IS NOT NULL AND v."city" <> ''
        GROUP BY 1, 2, 3
        ORDER BY visits DESC
        LIMIT 20
      `),
      prisma.$queryRaw<Array<{ path: string; visits: number; visitors: number }>>(Prisma.sql`
        SELECT v."path", count(*)::int AS visits,
               count(DISTINCT ${visitorKey()})::int AS visitors
        FROM "WebVisit" v
        ${currentFilter}
        GROUP BY 1
        ORDER BY visits DESC
        LIMIT 20
      `),
      prisma.webVisit.groupBy({
        by: ["referrer"],
        where: visitWhere(currentInput),
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 500,
      }),
      prisma.webVisit.groupBy({
        by: ["device"],
        where: visitWhere(currentInput),
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
      }),
      prisma.webVisit.groupBy({
        by: ["browser"],
        where: visitWhere(currentInput),
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
      }),
      prisma.webVisit.groupBy({
        by: ["os"],
        where: visitWhere(currentInput),
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
      }),
      prisma.webVisit.findMany({
        where: visitWhere(currentInput),
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
      prisma.$queryRaw<Array<{ bucket: string; views: number; visitors: number }>>(Prisma.sql`
        SELECT to_char(${truncVisit}, ${bucketFormat}) AS bucket,
               count(*)::int AS views,
               count(DISTINCT ${visitorKey()})::int AS visitors
        FROM "WebVisit" v
        ${currentFilter}
        GROUP BY 1
        ORDER BY 1
      `),
      prisma.$queryRaw<Array<{ bucket: string; sessions: number }>>(Prisma.sql`
        WITH ordered AS (
          SELECT ${visitorKey()} AS visitor_key, v."createdAt",
                 LAG(v."createdAt") OVER (PARTITION BY ${visitorKey()} ORDER BY v."createdAt") AS prev_at
          FROM "WebVisit" v
          ${currentFilter}
        ),
        flagged AS (
          SELECT visitor_key, "createdAt",
                 CASE WHEN prev_at IS NULL
                        OR "createdAt" - prev_at > interval '${Prisma.raw(String(SESSION_GAP_MINUTES))} minutes'
                      THEN 1 ELSE 0 END AS is_new
          FROM ordered
        ),
        sessions AS (
          SELECT visitor_key, "createdAt",
                 SUM(is_new) OVER (PARTITION BY visitor_key ORDER BY "createdAt") AS session_no
          FROM flagged
        ),
        bounds AS (
          SELECT visitor_key, session_no, min("createdAt") AS first_at
          FROM sessions GROUP BY 1, 2
        )
        SELECT to_char(${truncSession}, ${bucketFormat}) AS bucket, count(*)::int AS sessions
        FROM bounds
        GROUP BY 1
        ORDER BY 1
      `),
      prisma.analyticsEvent.findMany({
        where: {
          name: { in: [...REGISTRATION_STEPS] },
          ...(range.start ? { createdAt: { gte: range.start, lt: range.end } } : {}),
        },
        select: {
          name: true,
          sessionId: true,
          visitorId: true,
          userId: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
        take: 100_000,
      }),
      prisma.application.findMany({
        where: {
          ...(range.start ? { createdAt: { gte: range.start, lt: range.end } } : {}),
        },
        select: {
          createdAt: true,
          formData: true,
          documents: { select: { status: true, fileUrl: true, updatedAt: true } },
          payments: { select: { status: true, createdAt: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20_001,
      }),
      previousInput
        ? prisma.application.findMany({
            where: { createdAt: { gte: previousInput.start!, lt: previousInput.end! } },
            select: {
              createdAt: true,
              formData: true,
              documents: { select: { status: true, fileUrl: true, updatedAt: true } },
              payments: { select: { status: true, createdAt: true } },
            },
            take: 20_001,
          })
        : Promise.resolve([]),
      prisma.application.findMany({
        where: {
          agentId: { not: null },
          ...(range.start ? { createdAt: { gte: range.start, lt: range.end } } : {}),
        },
        select: {
          id: true, visaConfigKey: true, formData: true, status: true, updatedAt: true,
          documents: { select: { documentId: true, status: true, fileUrl: true, updatedAt: true } },
          payments: { select: { status: true, createdAt: true } },
          appointments: { select: { createdAt: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 10_001,
      }),
      prisma.analyticsEvent.findMany({
        where: {
          name: { in: [agentFunnelEvent, agentCancellationEvent] },
          userId: { not: null },
          ...(range.start ? { createdAt: { gte: range.start, lt: range.end } } : {}),
        },
        select: { name: true, userId: true, properties: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 20_001,
      }),
      prisma.visaConfigOverride.findMany({
        where: { status: "PUBLISHED" },
        select: { configKey: true, config: true },
      }),
      prisma.webVisit.count({
        where: {
          ...(range.start ? { createdAt: { gte: range.start, lt: range.end } } : {}),
        },
      }),
      prisma.webVisit.count({
        where: {
          countryCode: "DEV",
          ...(range.start ? { createdAt: { gte: range.start, lt: range.end } } : {}),
        },
      }),
      prisma.webVisit.count({
        where: {
          OR: [{ countryCode: "XX" }, { countryCode: null }],
          ...(range.start ? { createdAt: { gte: range.start, lt: range.end } } : {}),
        },
      }),
    ]);

    const totalVisits = currentMetrics.pageViews;
    const application = applicationJourney(currentCohort.slice(0, 20_000));
    const previousApplication = previousCohort.length
      ? applicationJourney(previousCohort.slice(0, 20_000))
      : null;
    const registration = registrationJourney(registrationEvents);
    const eventsWithoutVisitor = registrationEvents.filter((event) => !event.visitorId).length;
    if (eventsWithoutVisitor > 0) {
      registration.note += ` ${eventsWithoutVisitor} of ${registrationEvents.length} historical registration events have no visitor id and are grouped by browser session, so this journey may be undercounted.`;
    }

    const countries: CountryRow[] = countryRows.map((row) => ({
      code: row.countryCode,
      name: displayLocation(row.countryCode, row.country),
      flag: getCountryFlag(row.countryCode),
      visits: Number(row.visits),
      visitors: Number(row.visitors),
      percentage: percent(Number(row.visits), totalVisits),
    }));

    const cities: CityRow[] = cityRows.map((row) => ({
      city: row.city,
      country: displayLocation(row.countryCode, row.country),
      code: row.countryCode,
      flag: getCountryFlag(row.countryCode),
      visits: Number(row.visits),
      percentage: percent(Number(row.visits), totalVisits),
    }));

    const pages: PageRow[] = pageRows.map((row) => ({
      path: row.path,
      label: pageLabel(row.path),
      visits: Number(row.visits),
      visitors: Number(row.visitors),
      percentage: percent(Number(row.visits), totalVisits),
    }));

    const sourceMap = new Map<string, { key: string; label: string; visits: number }>();
    for (const row of referrerRows) {
      const source = trafficSource(row.referrer);
      const current = sourceMap.get(source.key) ?? { ...source, visits: 0 };
      current.visits += row._count.id;
      sourceMap.set(source.key, current);
    }
    const sources: SourceRow[] = Array.from(sourceMap.values())
      .sort((a, b) => b.visits - a.visits)
      .map((row) => ({ ...row, percentage: percent(row.visits, totalVisits) }));

    const techRows = (rows: Array<{ _count: { id: number }; device?: string | null; browser?: string | null; os?: string | null }>): TechRow[] =>
      rows.map((row) => {
        const count = row._count.id;
        return {
          name: row.device ?? row.browser ?? row.os ?? "Unknown",
          count,
          percentage: percent(count, totalVisits),
        };
      });

    const devices = techRows(deviceRows);
    const browsers = techRows(browserRows);
    const operatingSystems = techRows(osRows);

    const recentVisits: RecentVisit[] = recentRows.map((visit) => {
      const source = trafficSource(visit.referrer);
      return {
        id: visit.id,
        path: visit.path,
        pathLabel: pageLabel(visit.path),
        category: visit.countryCode === "DEV" ? "local" : trafficCategoryForPath(visit.path),
        referrer: visit.referrer,
        source: source.key,
        sourceLabel: source.label,
        ip: visit.ip,
        country: visit.country,
        countryCode: visit.countryCode,
        locationLabel: displayLocation(visit.countryCode, visit.country),
        flag: getCountryFlag(visit.countryCode),
        city: visit.city,
        region: visit.region,
        device: visit.device,
        browser: visit.browser,
        os: visit.os,
        createdAt: visit.createdAt.toISOString(),
      };
    });

    const trendKeys = bucketKeys(trendStart, now, granularity);
    const trendMap = new Map<string, TrendPoint>();
    for (const key of trendKeys) {
      trendMap.set(key, { bucket: key, pageViews: 0, uniqueVisitors: 0, sessions: 0 });
    }
    for (const row of trendViewRows) {
      const point = trendMap.get(row.bucket) ?? {
        bucket: row.bucket,
        pageViews: 0,
        uniqueVisitors: 0,
        sessions: 0,
      };
      point.pageViews = Number(row.views);
      point.uniqueVisitors = Number(row.visitors);
      trendMap.set(row.bucket, point);
    }
    for (const row of trendSessionRows) {
      const point = trendMap.get(row.bucket) ?? {
        bucket: row.bucket,
        pageViews: 0,
        uniqueVisitors: 0,
        sessions: 0,
      };
      point.sessions = Number(row.sessions);
      trendMap.set(row.bucket, point);
    }
    const trendPoints = Array.from(trendMap.values()).sort((a, b) => a.bucket.localeCompare(b.bucket));

    const abandonmentDaysRaw = Number(process.env.ANALYTICS_ABANDONMENT_DAYS);
    const abandonmentDays =
      Number.isSafeInteger(abandonmentDaysRaw) && abandonmentDaysRaw > 0 && Number.isFinite(addDays(now, -abandonmentDaysRaw).getTime())
        ? abandonmentDaysRaw : 7;
    const stalestActivity = addDays(now, -abandonmentDays);
    const funnelConfig = (config: VisaConfig): AgentFunnelConfig => {
      const flow = resolveFlow(config);
      const afterSubmission: AgentFunnelStage[] = [];
      const requiredDocuments = config.documentsRequired.filter((doc) => doc.required).map((doc) => doc.id);
      if (flow.requiresDocuments && requiredDocuments.length) afterSubmission.push("documents");
      if (flow.requiresAppointment && !flow.requirePaymentBeforeAppointment) afterSubmission.push("appointment");
      if (flow.requiresPayment) afterSubmission.push("payment");
      if (flow.requiresAppointment && flow.requirePaymentBeforeAppointment) afterSubmission.push("appointment");
      return {
        formSteps: config.steps.map((step, index) => index === config.steps.length - 1
          ? `${step.title} and submit` : step.title),
        requiredDocuments,
        afterSubmission,
      };
    };
    const configuration = Object.fromEntries(
      Object.entries(VISA_CONFIGS).map(([key, config]) => [key, funnelConfig(config)])
    );
    for (const override of overrideRows) {
      configuration[override.configKey] = funnelConfig(normalizeVisaConfig(override.config));
    }

    const apps = agentApplications.slice(0, 10_000);
    const { latestBlocker, ...activity } = summarizeAgentActivity(
      agentEvents.slice(0, 20_000),
      new Map(apps.map((app) => [app.id, app])),
      configuration,
      stalestActivity
    );
    const agentCohorts = summarizeAgentFunnel(apps, configuration, stalestActivity, latestBlocker)
      .map((cohort) => ({
        ...cohort,
        name: humanizeKey(cohort.key),
        completionRate: ratio(cohort.completed, cohort.started),
      }))
      .sort((a, b) => b.started - a.started);
    const agentProgress: AgentProgress = {
      abandonmentDays,
      totalStarted: apps.length,
      totalSubmitted: agentCohorts.reduce((total, cohort) => total + cohort.submitted, 0),
      totalCompleted: agentCohorts.reduce((total, cohort) => total + cohort.completed, 0),
      truncated: agentApplications.length > 10_000 || agentEvents.length > 20_000,
      cohorts: agentCohorts,
      ...activity,
    };

    const biggest = biggestDropOff(application);
    const conversion = application.available ? application.completionRate : null;
    const previousConversion = previousApplication?.available ? previousApplication.completionRate : null;
    const unknownShare = percent(unknownLocation, totalRecorded) / 100;

    const kpis: KpiMetric[] = [
      {
        key: "pageViews",
        label: "Page views",
        value: currentMetrics.pageViews,
        format: "number",
        hint: "Every page load recorded by the visitor tracker.",
        comparison: comparison(currentMetrics.pageViews, previousMetrics?.pageViews ?? null, period),
      },
      {
        key: "uniqueVisitors",
        label: "Unique visitors",
        value: currentMetrics.uniqueVisitors,
        format: "number",
        hint: "Distinct anonymous browsers, not people or accounts.",
        comparison: comparison(currentMetrics.uniqueVisitors, previousMetrics?.uniqueVisitors ?? null, period),
      },
      {
        key: "sessions",
        label: "Sessions",
        value: currentMetrics.sessions,
        format: "number",
        hint: "Visits grouped per visitor with a 30-minute inactivity gap.",
        comparison: comparison(currentMetrics.sessions, previousMetrics?.sessions ?? null, period),
      },
      {
        key: "registrations",
        label: "Registrations completed",
        value: registrations,
        format: "number",
        hint: "New applicant and agent accounts created in the period (admins excluded).",
        comparison: comparison(registrations, previousRegistrations, period),
      },
      {
        key: "applicationsSubmitted",
        label: "Applications submitted",
        value: applicationsSubmitted,
        format: "number",
        hint: "Applications submitted by any user during the selected period.",
        comparison: comparison(applicationsSubmitted, previousApplicationsSubmitted, period),
      },
      {
        key: "conversionRate",
        label: "Application conversion",
        value: conversion,
        format: "percent",
        hint: "Applications submitted ÷ applications started in the same period.",
        comparison: comparison(conversion, previousConversion, period),
      },
      {
        key: "avgSession",
        label: "Average session",
        value: currentMetrics.avgSessionSeconds,
        format: "duration",
        hint: "Average active time between the first and last page view, for sessions with 2+ pages.",
        comparison: comparison(
          currentMetrics.avgSessionSeconds,
          previousMetrics?.avgSessionSeconds ?? null,
          period
        ),
      },
    ];

    const dataQuality: DataQuality = {
      totalRecorded,
      localExcluded,
      unknownLocation,
      unknownShare,
      visitsSince: visitsSince?.createdAt.toISOString() ?? null,
      eventsSince: eventsSince?.createdAt.toISOString() ?? null,
      sessionGapMinutes: SESSION_GAP_MINUTES,
      eventsWithoutVisitor,
    };

    const insights = buildInsights({
      totalVisits,
      devices,
      sources,
      pages,
      unknownShare,
      unknownLocation,
      localExcluded,
      registration,
      application,
      agent: agentProgress,
    });

    const filterOptions = {
      countries: filterCountryRows
        .filter((row) => row.countryCode || row.country)
        .map((row) => ({
          code: row.countryCode ?? "XX",
          name: displayLocation(row.countryCode, row.country),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };

    const selectedCountry = countryCode
      ? displayLocation(
          countryCode,
          countryRows.find((row) => row.countryCode === countryCode)?.country ?? null
        )
      : null;

    const response: AnalyticsResponse = {
      scope: {
        period,
        periodLabel: PERIODS[period].label,
        start: range.start?.toISOString() ?? null,
        end: range.end.toISOString(),
        traffic,
        trafficLabel: TRAFFIC_LABELS[traffic],
        countryCode,
        countryName: selectedCountry,
        comparisonLabel: range.comparisonLabel,
      },
      summary: {
        pageViews: currentMetrics.pageViews,
        uniqueVisitors: currentMetrics.uniqueVisitors,
        sessions: currentMetrics.sessions,
        registrations,
        applicationsSubmitted,
        conversionRate: conversion,
        avgSessionSeconds: currentMetrics.avgSessionSeconds,
        biggestDropOff: biggest,
      },
      kpis,
      trend: { granularity, points: trendPoints },
      countries,
      cities,
      pages,
      sources,
      devices,
      browsers,
      operatingSystems,
      journeys: { registration, application },
      agentProgress,
      insights,
      dataQuality,
      recentVisits,
      filterOptions,
      updatedAt: now.toISOString(),
    };

    return NextResponse.json(response);
  } catch (err: unknown) {
    console.error("[Admin Analytics API Error]", err);
    return jsonError(500, "Failed to fetch analytics", "ANALYTICS_ERROR");
  }
}
