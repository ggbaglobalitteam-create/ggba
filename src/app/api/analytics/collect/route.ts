import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { getSessionRole, getSessionUserId } from "@/lib/api/routeUtils";
import { agentFunnelEvent, agentFunnelProperties } from "@/lib/analytics/agentFunnelEvents";
import { isAnalyticsEventName, sanitizeProperties } from "@/lib/analytics/events";
import { extractRequestGeo } from "@/lib/analytics/geo";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  name: z.string().min(1).max(60),
  sessionId: z.string().min(8).max(80),
  visitorId: z.string().min(8).max(100).optional(),
  path: z.string().max(300).optional(),
  properties: z
    .record(z.string(), z.union([z.string().max(200), z.number(), z.boolean()]))
    .optional(),
});

const WINDOW_MS = 60_000;
const MAX_EVENTS_PER_WINDOW = 120;
const buckets = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    if (buckets.size > 5000) {
      buckets.forEach((value, bucketKey) => {
        if (value.resetAt <= now) buckets.delete(bucketKey);
      });
    }
    return false;
  }
  current.count += 1;
  return current.count > MAX_EVENTS_PER_WINDOW;
}

function clientKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

export async function POST(request: NextRequest) {
  if (isRateLimited(clientKey(request))) {
    return NextResponse.json({ error: "Too many events" }, { status: 429 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isAnalyticsEventName(parsed.data.name)) {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }

  const session = await auth().catch(() => null);
  const userId = getSessionUserId(session);
  const geo = extractRequestGeo(request.headers);

  try {
    let properties = sanitizeProperties(parsed.data.properties);
    if (parsed.data.name === agentFunnelEvent) {
      if (!userId || getSessionRole(session) !== "AGENT") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const event = agentFunnelProperties.safeParse(parsed.data.properties);
      if (!event.success) return NextResponse.json({ error: "Invalid agent activity" }, { status: 400 });
      if (event.data.kind === "blocked") {
        const application = await prisma.application.findFirst({
          where: { id: event.data.applicationId, agent: { userId } },
          select: { id: true },
        });
        if (!application) return NextResponse.json({ error: "Application not found" }, { status: 404 });
      }
      properties = event.data;
    }
    await prisma.analyticsEvent.create({
      data: {
        name: parsed.data.name,
        sessionId: parsed.data.sessionId,
        visitorId: parsed.data.visitorId ?? null,
        userId,
        path: parsed.data.name === agentFunnelEvent ? undefined : parsed.data.path,
        country: geo.country,
        properties,
      },
    });
  } catch (error) {
    console.error("[analytics/collect]", error);
    return NextResponse.json({ error: "Could not store event" }, { status: 500 });
  }

  return new NextResponse(null, { status: 204 });
}
