import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { COUNTRY_NAMES, parseUserAgent, maskIp } from "@/lib/analytics/geo";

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

    // Extract IP from standard headers
    const forwardedFor = req.headers.get("x-forwarded-for");
    const realIp = req.headers.get("x-real-ip");
    const rawIp = forwardedFor ? forwardedFor.split(",")[0].trim() : (realIp || "127.0.0.1");

    // Geo headers from Vercel / Cloudflare / edge proxies
    const cfCountry = req.headers.get("cf-ipcountry");
    const vercelCountry = req.headers.get("x-vercel-ip-country");
    const genericCountryCode = req.headers.get("x-country-code");

    let countryCode = (cfCountry || vercelCountry || genericCountryCode || "").toUpperCase();
    let city = req.headers.get("x-vercel-ip-city") || req.headers.get("x-city") || null;
    let region = req.headers.get("x-vercel-ip-country-region") || req.headers.get("x-region") || null;

    const isLocal =
      rawIp === "127.0.0.1" ||
      rawIp === "::1" ||
      rawIp.startsWith("192.168.") ||
      rawIp.startsWith("10.") ||
      rawIp.startsWith("localhost");

    if (!countryCode) {
      if (isLocal) {
        countryCode = "DEV";
        city = city || "Localhost";
        region = region || "Development";
      } else {
        countryCode = "XX";
      }
    }

    const country =
      COUNTRY_NAMES[countryCode] ||
      (countryCode === "XX" ? "Unknown Location" : countryCode);

    // UA parsing
    const effectiveUa = clientUa || req.headers.get("user-agent") || "";
    const { device, browser, os } = parseUserAgent(effectiveUa);

    const safeIp = maskIp(rawIp);

    // Asynchronously insert visit
    await prisma.webVisit.create({
      data: {
        visitorId: typeof visitorId === "string" && visitorId.length > 0 ? visitorId.slice(0, 100) : "anon",
        path: path.slice(0, 255),
        referrer: typeof referrer === "string" && referrer.length > 0 ? referrer.slice(0, 500) : null,
        ip: safeIp,
        country: country.slice(0, 100),
        countryCode: countryCode.slice(0, 10),
        city: city ? city.slice(0, 100) : null,
        region: region ? region.slice(0, 100) : null,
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
