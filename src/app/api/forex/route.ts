import { NextResponse } from "next/server";
import { createForexCache } from "@/lib/forex/provider";

export const dynamic = "force-dynamic";

const getForex = createForexCache();

export async function GET() {
  const { snapshot, cacheSeconds } = await getForex();

  return NextResponse.json(snapshot, {
    headers: { "Cache-Control": `public, max-age=0, s-maxage=${cacheSeconds}` },
  });
}
