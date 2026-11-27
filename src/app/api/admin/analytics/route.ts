import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { getCountryFlag } from "@/lib/analytics/geo";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
    if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

    const { searchParams } = new URL(req.url);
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
    ]);

    const uniqueVisitors = uniqueVisitorsList.length;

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

    return NextResponse.json({
      summary: {
        totalVisits,
        uniqueVisitors,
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
    });
  } catch (err: unknown) {
    console.error("[Admin Analytics API Error]", err);
    return jsonError(500, "Failed to fetch analytics", "ANALYTICS_ERROR");
  }
}
