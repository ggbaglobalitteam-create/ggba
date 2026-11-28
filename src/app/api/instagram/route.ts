import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const GRAPH_VERSION = "v21.0";
const FEED_LIMIT = 12;
const CACHE_SECONDS = 1800;

type InstagramMedia = {
  id?: string;
  caption?: string;
  media_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp?: string;
};

export type InstagramFeedItem = {
  id: string;
  caption: string;
  imageUrl: string | null;
  permalink: string;
  mediaType: string;
  timestamp: string | null;
};

function normalize(media: InstagramMedia): InstagramFeedItem | null {
  if (!media.id || !media.permalink) return null;
  // Videos and carousels expose a still frame via thumbnail_url; fall back to media_url.
  const imageUrl =
    media.media_type === "VIDEO" || media.media_type === "CAROUSEL_ALBUM"
      ? media.thumbnail_url ?? media.media_url ?? null
      : media.media_url ?? media.thumbnail_url ?? null;

  return {
    id: media.id,
    caption: (media.caption ?? "").trim(),
    imageUrl,
    permalink: media.permalink,
    mediaType: media.media_type ?? "IMAGE",
    timestamp: media.timestamp ?? null,
  };
}

/**
 * Serves the @ggba_global Instagram feed. Requires an Instagram Graph API
 * long-lived access token in INSTAGRAM_ACCESS_TOKEN; without one the endpoint
 * returns an empty, unconfigured feed so the homepage section degrades cleanly.
 */
export async function GET() {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  if (!token) {
    return NextResponse.json(
      { configured: false, items: [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/me/media`);
    url.searchParams.set("fields", "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp");
    url.searchParams.set("limit", String(FEED_LIMIT));
    url.searchParams.set("access_token", token);

    const response = await fetch(url, { next: { revalidate: CACHE_SECONDS } });
    if (!response.ok) {
      console.error("[instagram] feed request failed", response.status);
      return NextResponse.json(
        { configured: true, items: [] },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const json = (await response.json()) as { data?: InstagramMedia[] };
    const items = (Array.isArray(json.data) ? json.data : [])
      .map(normalize)
      .filter((item): item is InstagramFeedItem => item !== null)
      .slice(0, FEED_LIMIT);

    return NextResponse.json(
      { configured: true, items },
      { headers: { "Cache-Control": `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=60` } }
    );
  } catch (error) {
    console.error("[instagram] feed request errored", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { configured: true, items: [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
