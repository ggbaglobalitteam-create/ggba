import { NextResponse } from "next/server";

import { getInstagramFeed } from "@/lib/instagramFeed";

export const dynamic = "force-dynamic";

/** Serves the @ggba_global gallery feed. Service credentials stay server-side. */
export async function GET() {
  const feed = await getInstagramFeed();
  return NextResponse.json(feed, { headers: { "Cache-Control": "no-store" } });
}
