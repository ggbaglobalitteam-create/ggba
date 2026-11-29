import { NextRequest, NextResponse } from "next/server";

const GRAPH_VERSION = "v25.0";
const CACHE_SECONDS = 3600;

type EmbedCacheEntry = {
  html: string;
  fetchedAt: number;
  expiresAt: number;
};

const globalForEmbeds = globalThis as typeof globalThis & {
  __ggbaInstagramEmbedCache?: Map<string, EmbedCacheEntry>;
};

function cacheStore() {
  if (!globalForEmbeds.__ggbaInstagramEmbedCache) {
    globalForEmbeds.__ggbaInstagramEmbedCache = new Map();
  }
  return globalForEmbeds.__ggbaInstagramEmbedCache;
}

function canonicalInstagramUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (!/(^|\.)instagram\.com$/i.test(url.hostname)) return null;
    if (!/^\/(p|reel|tv)\/[^/]+\/?$/i.test(url.pathname)) return null;

    const parts = url.pathname.split("/").filter(Boolean);
    return `https://www.instagram.com/${parts[0].toLowerCase()}/${parts[1]}/`;
  } catch {
    return null;
  }
}

/**
 * Tokenless Meta oEmbed for a single public post/Reel. Only the returned embed
 * HTML is used, strictly to render the post in the frontend. No caption or
 * media metadata is extracted from this endpoint.
 */
export async function GET(request: NextRequest) {
  const permalink = canonicalInstagramUrl(request.nextUrl.searchParams.get("url") ?? "");
  if (!permalink) {
    return NextResponse.json(
      { html: null, error: "Invalid Instagram URL" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const store = cacheStore();
  const cached = store.get(permalink);
  if (cached && Date.now() < cached.expiresAt) {
    return NextResponse.json(
      { html: cached.html, cached: true },
      { headers: { "Cache-Control": `public, s-maxage=${CACHE_SECONDS}` } }
    );
  }

  try {
    const endpoint = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/instagram_oembed`);
    endpoint.searchParams.set("url", permalink);
    endpoint.searchParams.set("maxwidth", "658");
    endpoint.searchParams.set("omitscript", "true");

    const response = await fetch(endpoint, { cache: "no-store" });
    if (!response.ok) throw new Error(`oEmbed HTTP ${response.status}`);

    const json = (await response.json()) as {
      provider_name?: string;
      html?: string;
    };

    if (
      json.provider_name !== "Instagram" ||
      typeof json.html !== "string" ||
      !json.html.includes("instagram-media")
    ) {
      throw new Error("Unexpected oEmbed response");
    }

    const entry: EmbedCacheEntry = {
      html: json.html,
      fetchedAt: Date.now(),
      expiresAt: Date.now() + CACHE_SECONDS * 1000,
    };
    store.set(permalink, entry);

    return NextResponse.json(
      { html: json.html, cached: false },
      { headers: { "Cache-Control": `public, s-maxage=${CACHE_SECONDS}` } }
    );
  } catch (error) {
    console.error(
      "[instagram] oEmbed fetch failed",
      error instanceof Error ? error.message : error
    );

    if (cached) {
      return NextResponse.json(
        { html: cached.html, cached: true, stale: true },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { html: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
