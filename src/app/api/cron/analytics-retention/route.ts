import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";

import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const RETENTION_DAYS = 90;

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const expected = Buffer.from(secret);
  const received = Buffer.from(token);
  if (expected.length !== received.length) return false;
  try {
    return timingSafeEqual(expected, received);
  } catch {
    return false;
  }
}

async function handle(request: NextRequest) {
  if (!process.env.CRON_SECRET?.trim()) {
    return NextResponse.json({ error: "Cron is not configured" }, { status: 503 });
  }
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const deleted = await prisma.analyticsEvent.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });

  await prisma.authThrottle.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await prisma.verificationToken.deleteMany({ where: { expires: { lt: new Date() } } });
  const visitsRetention = Number(process.env.WEB_VISIT_RETENTION_DAYS);
  if (Number.isSafeInteger(visitsRetention) && visitsRetention > 0) await prisma.webVisit.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - visitsRetention * 86_400_000) } },
  });

  return NextResponse.json({ ok: true, deleted: deleted.count, cutoff: cutoff.toISOString() });
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
