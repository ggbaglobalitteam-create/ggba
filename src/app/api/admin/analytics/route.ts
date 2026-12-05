import { summarizeAgentFunnel } from "@/lib/analytics/agentFunnel";
import { VISA_CONFIGS } from "@/lib/visaConfig";
import { normalizeVisaConfig } from "@/lib/visaConfigSchema";
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { getCountryFlag } from "@/lib/analytics/geo";
import {
  FUNNEL_STEPS,
  FUNNEL_STEP_LABELS,
  type FunnelStep,
} from "@/lib/analytics/events";

export const dynamic = "force-dynamic";

const RANGE_DAYS = [7, 30, 90];

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[middle - 1] + sorted[middle]) / 2)
    : Math.round(sorted[middle]);
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
    if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

    const { searchParams } = new URL(req.url);

    // Web visit report window (today / 7d / 30d / all).
    const period = searchParams.get("period") || "30d";
    const now = new Date();
    let startDate: Date | undefined;

    if (period === "today") {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    } else if (period === "7d") {
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (period === "30d") {
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } // "all" has startDate = undefined

    const where = startDate ? { createdAt: { gte: startDate } } : {};
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);

    // Funnel report window (7 / 30 / 90 days).
    const requestedDays = Number(searchParams.get("days") ?? 30);
    const days = RANGE_DAYS.includes(requestedDays) ? requestedDays : 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [
      totalVisits,
      uniqueVisitorsList,
      todayVisits,
      countryGroups,
      cityGroups,
      pageGroups,
      deviceGroups,
      browserGroups,
      recentVisits,
      events,
    ] = await Promise.all([
      prisma.webVisit.count({ where }),
      prisma.webVisit.findMany({
        where,
        distinct: ["visitorId"],
        select: { visitorId: true },
      }),
      prisma.webVisit.count({ where: { createdAt: { gte: todayMidnight } } }),
      prisma.webVisit.groupBy({
        by: ["country", "countryCode"],
        where,
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 10,
      }),
      prisma.webVisit.groupBy({
        by: ["city", "country", "countryCode"],
        where: {
          ...where,
          city: { not: null },
        },
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 10,
      }),
      prisma.webVisit.groupBy({
        by: ["path"],
        where,
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 10,
      }),
      prisma.webVisit.groupBy({
        by: ["device"],
        where,
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
      }),
      prisma.webVisit.groupBy({
        by: ["browser"],
        where,
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
      }),
      prisma.webVisit.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.analyticsEvent.findMany({
        where: {
          createdAt: { gte: since },
          name: { in: [...FUNNEL_STEPS, "page_view"] },
        },
        select: { name: true, sessionId: true, createdAt: true, country: true },
        orderBy: { createdAt: "asc" },
        take: 100_000,
      }),
    ]);

    // Format countries with flag and %
    const countries = countryGroups.map((c) => ({
      name: c.country,
      code: c.countryCode,
      flag: getCountryFlag(c.countryCode),
      count: c._count.id,
      percentage: totalVisits > 0 ? Math.round((c._count.id / totalVisits) * 100) : 0,
    }));

    // Format cities
    const cities = cityGroups.map((c) => ({
      city: c.city || "Unknown",
      country: c.country,
      code: c.countryCode,
      flag: getCountryFlag(c.countryCode),
      count: c._count.id,
      percentage: totalVisits > 0 ? Math.round((c._count.id / totalVisits) * 100) : 0,
    }));

    // Format top pages
    const topPages = pageGroups.map((p) => ({
      path: p.path,
      count: p._count.id,
      percentage: totalVisits > 0 ? Math.round((p._count.id / totalVisits) * 100) : 0,
    }));

    // Format devices
    const deviceStats = deviceGroups.map((d) => ({
      name: d.device || "Unknown",
      count: d._count.id,
      percentage: totalVisits > 0 ? Math.round((d._count.id / totalVisits) * 100) : 0,
    }));

    // Format browsers
    const browserStats = browserGroups.map((b) => ({
      name: b.browser || "Unknown",
      count: b._count.id,
      percentage: totalVisits > 0 ? Math.round((b._count.id / totalVisits) * 100) : 0,
    }));

    // First occurrence of each funnel step per session, so repeated visits do
    // not inflate the funnel.
    const firstByStep = new Map<FunnelStep, Map<string, number>>();
    for (const step of FUNNEL_STEPS) firstByStep.set(step, new Map());

    const pageViewSessions = new Set<string>();
    const eventCountries = new Map<string, Set<string>>();

    for (const event of events) {
      if (event.name === "page_view") {
        pageViewSessions.add(event.sessionId);
      } else if (firstByStep.has(event.name as FunnelStep)) {
        const store = firstByStep.get(event.name as FunnelStep)!;
        const time = event.createdAt.getTime();
        if (!store.has(event.sessionId)) store.set(event.sessionId, time);
      }

      if (event.country) {
        const set = eventCountries.get(event.country) ?? new Set<string>();
        set.add(event.sessionId);
        eventCountries.set(event.country, set);
      }
    }

    let previous: Map<string, number> | undefined;
    const funnel = FUNNEL_STEPS.map((step) => {
      const candidates = firstByStep.get(step)!;
      const reached = new Map<string, number>();
      const deltas: number[] = [];
      for (const [sessionId, time] of candidates.entries()) {
        const earlier = previous?.get(sessionId);
        if (!previous || (earlier !== undefined && time >= earlier)) {
          reached.set(sessionId, time);
          if (earlier !== undefined) deltas.push((time - earlier) / 1000);
        }
      }
      const conversion = previous?.size ? reached.size / previous.size : null;
      previous = reached;
      return {
        step, label: FUNNEL_STEP_LABELS[step], sessions: reached.size,
        conversionFromPrevious: conversion, dropOff: conversion === null ? null : 1 - conversion,
        medianSecondsFromPrevious: median(deltas),
      };
    });

    const parsedDays = Number(process.env.ANALYTICS_ABANDONMENT_DAYS);
    const abandonmentDays = Number.isSafeInteger(parsedDays) && parsedDays > 0 ? parsedDays : null;
    const [cases, overrides] = await Promise.all([
      prisma.application.findMany({
        where: { agentId: { not: null }, createdAt: { gte: since } },
        select: { visaConfigKey: true, formData: true, updatedAt: true },
        orderBy: { createdAt: "desc" }, take: 10_001,
      }),
      prisma.visaConfigOverride.findMany({ where: { status: "PUBLISHED" }, select: { configKey: true, config: true } }),
    ]);
    const labels = Object.fromEntries(Object.entries(VISA_CONFIGS).map(([key, config]) => [key, config.steps.map((step) => step.title)]));
    for (const override of overrides) labels[override.configKey] = normalizeVisaConfig(override.config).steps.map((step) => step.title);
    const agentFunnel = summarizeAgentFunnel(cases.slice(0, 10_000), labels,
      abandonmentDays ? new Date(now.getTime() - abandonmentDays * 86_400_000) : new Date(0));

    const traffic = {
      totalSessions: pageViewSessions.size,
      totalPageViews: events.filter((event) => event.name === "page_view").length,
      countries: Array.from(eventCountries.entries())
        .map(([country, sessions]) => ({ country, sessions: sessions.size }))
        .sort((a, b) => b.sessions - a.sessions)
        .slice(0, 10),
    };

    return NextResponse.json({
      summary: {
        totalVisits,
        uniqueVisitors: uniqueVisitorsList.length,
        todayVisits,
        topCountry: countries[0]?.name || "None yet",
        topCountryFlag: countries[0]?.flag || "🌐",
      },
      countries,
      cities,
      topPages,
      deviceStats,
      browserStats,
      recentVisits: recentVisits.map((v) => ({
        id: v.id,
        path: v.path,
        referrer: v.referrer,
        ip: v.ip,
        country: v.country,
        countryCode: v.countryCode,
        flag: getCountryFlag(v.countryCode),
        city: v.city,
        region: v.region,
        device: v.device,
        browser: v.browser,
        os: v.os,
        createdAt: v.createdAt.toISOString(),
      })),
      period,
      range: { days, since: since.toISOString() },
      funnel,
      agentFunnel,
      abandonmentDays,
      agentFunnelTruncated: cases.length > 10_000,
      traffic,
      baselineNote:
        "Event collection starts when analytics ships; earlier traffic is not backfilled.",
    });
  } catch (err: unknown) {
    console.error("[Admin Analytics API Error]", err);
    return jsonError(500, "Failed to fetch analytics", "ANALYTICS_ERROR");
  }
}
