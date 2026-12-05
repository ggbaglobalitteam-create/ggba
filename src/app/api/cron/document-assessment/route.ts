import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processDocumentAssessment } from "@/lib/ocr/worker";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const expected = Buffer.from(`Bearer ${secret}`);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  if (!secret || expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return new Response(null, { status: 401 });
  }
  return NextResponse.json(await processDocumentAssessment());
}
