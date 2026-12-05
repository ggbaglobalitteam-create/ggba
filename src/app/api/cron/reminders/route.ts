import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";

import { jsonError } from "@/lib/api/routeUtils";
import { isReminderDryRun, isReminderRule } from "@/lib/reminders/rules";
import { runReminders } from "@/lib/reminders/runner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
    return jsonError(503, "Cron is not configured (CRON_SECRET missing)", "CRON_DISABLED");
  }
  if (!isAuthorized(request)) {
    return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  }

  const params = request.nextUrl.searchParams;
  const ruleParam = params.get("rule") ?? "all";
  const dryRun =
    isReminderDryRun() || params.get("dryRun") === "1" || params.get("dryRun") === "true";

  if (ruleParam !== "all" && !isReminderRule(ruleParam)) {
    return jsonError(400, "Unknown reminder rule", "INVALID_RULE");
  }

  try {
    const summary = await runReminders({
      rule: ruleParam === "all" ? "all" : ruleParam,
      dryRun,
    });
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Reminder run failed";
    console.error("[cron/reminders]", error);
    return jsonError(500, message, "REMINDER_RUN_FAILED");
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
