import { NextResponse } from "next/server";

import { jsonError } from "@/lib/api/routeUtils";
import { listGlobalEvents } from "@/lib/server/globalEventsStore";

export const dynamic = "force-dynamic";

/** Published global events, newest first unless an admin set an explicit order. */
export async function GET() {
  try {
    const items = await listGlobalEvents({ publishedOnly: true });
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[events] failed to list published events", error);
    return jsonError(500, "Could not load events. Check the database connection.", "EVENTS_UNAVAILABLE");
  }
}
