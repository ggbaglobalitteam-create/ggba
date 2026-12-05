import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { extractRequestGeo, getRequestIp, maskIp, parseUserAgent } from "@/lib/analytics/geo";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { path, referrer, visitorId, userAgent: clientUa } = body;

    if (!path || typeof path !== "string") {
      return NextResponse.json({ success: false, error: "Invalid path" }, { status: 400 });
    }

    // Skip internal asset or tracking calls
    if (
      path.startsWith("/_next") ||
      path.startsWith("/api/analytics") ||
      path.includes("favicon.ico")
    ) {
      return NextResponse.json({ success: true, skipped: true });
    }

    const geo = extractRequestGeo(req.headers);
    const rawIp = getRequestIp(req.headers);

    // UA parsing
    const effectiveUa = clientUa || req.headers.get("user-agent") || "";
    const { device, browser, os } = parseUserAgent(effectiveUa);

    // Asynchronously insert visit
    await prisma.webVisit.create({
      data: {
        visitorId: typeof visitorId === "string" && visitorId.length > 0 ? visitorId.slice(0, 100) : "anon",
        path: path.slice(0, 255),
        referrer: typeof referrer === "string" && referrer.length > 0 ? referrer.slice(0, 500) : null,
        ip: maskIp(rawIp),
        country: (geo.country ?? "Unknown Location").slice(0, 100),
        countryCode: (geo.countryCode ?? "XX").slice(0, 10),
        city: geo.city ? geo.city.slice(0, 100) : null,
        region: geo.region ? geo.region.slice(0, 100) : null,
        device: device.slice(0, 50),
        browser: browser.slice(0, 50),
        os: os.slice(0, 50),
      },
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("[Analytics Track Error]", err);
    // Return 200/ok so tracking failures never break client user experience
    return NextResponse.json({ success: false, error: "Tracking error" }, { status: 200 });
  }
}
