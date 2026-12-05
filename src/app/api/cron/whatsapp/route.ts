import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { dispatchWhatsAppBatch } from "@/lib/whatsapp/queue";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return new Response(null, { status: 503 });
  const expected = Buffer.from(`Bearer ${secret}`);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return new Response(null, { status: 401 });
  }
  return NextResponse.json(await dispatchWhatsAppBatch());
}
