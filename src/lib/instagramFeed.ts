import { getManualEmbedUrls, normalizeInstagramUrl } from "./instagramEmbeds";
import { withThumbnails } from "./instagramThumbnails";

export type InstagramFeedItem = {
  id: string;
  caption: string;
  permalink: string;
  embedUrl: string;
  mediaType: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  thumbnailUrl: string | null;
  timestamp: string | null;
};

export type InstagramFeedResult = {
  configured: boolean;
  source: "live" | "cache" | "manual" | "none";
  stale: boolean;
  fetchedAt: string | null;
  items: InstagramFeedItem[];
};

type FeedCacheEntry = {
  items: InstagramFeedItem[];
  fetchedAt: number;
  expiresAt: number;
};

type ReefMedia = {
  media_id?: string;
  shortcode?: string;
  media_type?: string;
  product_type?: string;
  caption?: string | null;
  display_url?: string | null;
  is_video?: boolean;
  taken_at_timestamp?: number | string | null;
  timestamp?: number | string | null;
};

const DEFAULT_USERNAME = "ggba_global";
// ReefAPI returns at most 50 items per page and exposes pagination through
// page_info.next_max_id. The home feed shows every available post/reel, so we
// page until the provider says there is no next page.
const REEF_PAGE_SIZE = 50;
// Safety stop so a provider bug cannot loop forever. Set INSTAGRAM_FEED_LIMIT
// to cap the feed deliberately (unset = every available item, up to this cap).
const MAX_FEED_ITEMS = 1000;
const DEFAULT_CACHE_SECONDS = 3600;

const globalForFeed = globalThis as typeof globalThis & {
  __ggbaInstagramFeedCache?: FeedCacheEntry;
};

function positiveInt(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function withScheme(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function toIsoTimestamp(value: number | string | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;

  const numeric =
    typeof value === "number"
      ? value
      : /^\d+$/.test(value)
        ? Number(value)
        : null;

  if (numeric !== null) {
    const date = new Date(numeric > 1e12 ? numeric : numeric * 1000);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function permalinkFor(media: ReefMedia, fromReelsTab: boolean): string | null {
  const shortcode = media.shortcode;
  if (!shortcode) return null;

  const isReel =
    fromReelsTab ||
    media.product_type === "clips" ||
    media.product_type === "reels" ||
    media.product_type === "igtv" ||
    Boolean(media.is_video);

  const path = isReel ? "reel" : "p";
  return `https://www.instagram.com/${path}/${shortcode}/`;
}

function normalizeReefMedia(media: ReefMedia, fromReelsTab: boolean): InstagramFeedItem | null {
  const permalink = permalinkFor(media, fromReelsTab);
  if (!permalink || !media.shortcode) return null;

  const isReel =
    fromReelsTab ||
    media.product_type === "clips" ||
    media.product_type === "reels" ||
    Boolean(media.is_video);

  const mediaType: InstagramFeedItem["mediaType"] = isReel
    ? "VIDEO"
    : media.media_type?.toLowerCase() === "carousel"
      ? "CAROUSEL_ALBUM"
      : "IMAGE";

  return {
    id: media.shortcode,
    caption: (media.caption ?? "").trim(),
    permalink,
    embedUrl: `${permalink}embed/`,
    mediaType,
    thumbnailUrl: withScheme(media.display_url),
    timestamp: toIsoTimestamp(media.taken_at_timestamp ?? media.timestamp),
  };
}

type ReefPageInfo = {
  next_max_id?: string | null;
  max_id?: string | null;
  has_next_page?: boolean;
};

type ReefResponse = {
  ok?: boolean;
  data?: Record<string, unknown> & { page_info?: ReefPageInfo };
  error?: { message?: string };
};

const MAX_FEED_PAGES = Math.ceil(MAX_FEED_ITEMS / REEF_PAGE_SIZE) + 1;

async function readReefCollection(
  action: "posts" | "reels",
  apiKey: string,
  username: string,
  maxItems: number
): Promise<ReefMedia[]> {
  const collected: ReefMedia[] = [];
  let maxId: string | null = null;

  for (let page = 0; page < MAX_FEED_PAGES && collected.length < maxItems; page += 1) {
    const body: Record<string, unknown> = {
      username,
      limit: Math.min(REEF_PAGE_SIZE, maxItems - collected.length),
      details: true,
    };
    if (maxId) body.max_id = maxId;

    const response = await fetch(`https://api.reefapi.com/instagram/v1/${action}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`ReefAPI ${action} returned HTTP ${response.status}`);
    }

    const json = (await response.json()) as ReefResponse;

    if (!json.ok) {
      throw new Error(json.error?.message ?? `ReefAPI ${action} failed`);
    }

    const collection = json.data?.[action];
    const items = Array.isArray(collection) ? (collection as ReefMedia[]) : [];
    collected.push(...items);

    const pageInfo = json.data?.page_info;
    const nextMaxId = pageInfo?.next_max_id ?? pageInfo?.max_id ?? null;
    if (items.length === 0 || !pageInfo?.has_next_page || !nextMaxId || nextMaxId === maxId) {
      break;
    }
    maxId = nextMaxId;
  }

  return collected;
}

async function fetchLiveFeed(): Promise<InstagramFeedItem[]> {
  const apiKey = process.env.REEFAPI_API_KEY?.trim();
  if (!apiKey) throw new Error("REEFAPI_API_KEY is not configured");

  const username = process.env.INSTAGRAM_FEED_USERNAME?.trim() || DEFAULT_USERNAME;
  const maxItems = Math.min(
    positiveInt(process.env.INSTAGRAM_FEED_LIMIT, MAX_FEED_ITEMS),
    MAX_FEED_ITEMS
  );

  const [posts, reels] = await Promise.all([
    readReefCollection("posts", apiKey, username, maxItems),
    readReefCollection("reels", apiKey, username, maxItems),
  ]);

  const byId = new Map<string, InstagramFeedItem>();

  for (const media of reels) {
    const item = normalizeReefMedia(media, true);
    if (item) byId.set(item.id, item);
  }

  for (const media of posts) {
    const item = normalizeReefMedia(media, false);
    if (item && !byId.has(item.id)) byId.set(item.id, item);
  }

  return [...byId.values()].sort((a, b) => {
    const first = a.timestamp ? new Date(a.timestamp).getTime() : 0;
    const second = b.timestamp ? new Date(b.timestamp).getTime() : 0;
    return second - first;
  });
}

function manualFeed(): InstagramFeedItem[] {
  const seen = new Set<string>();

  return getManualEmbedUrls()
    .map(normalizeInstagramUrl)
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .map((item) => ({
      id: item.id,
      caption: "",
      permalink: item.permalink,
      embedUrl: item.embedUrl,
      mediaType: item.kind === "REEL" ? "VIDEO" : "IMAGE",
      thumbnailUrl: null,
      timestamp: null,
    }));
}

function cachedResult(source: "live" | "cache", cache: FeedCacheEntry): InstagramFeedResult {
  return {
    configured: Boolean(process.env.REEFAPI_API_KEY?.trim()),
    source,
    stale: source === "cache",
    fetchedAt: new Date(cache.fetchedAt).toISOString(),
    items: cache.items,
  };
}

/**
 * Returns the @ggba_global feed without any Instagram/Meta credentials.
 * Live discovery uses ReefAPI (service key stays server-side); temporary
 * failures fall back to the last good cache, then to manually managed URLs.
 */
export async function getInstagramFeed(): Promise<InstagramFeedResult> {
  const configured = Boolean(process.env.REEFAPI_API_KEY?.trim());
  const cacheSeconds = positiveInt(process.env.INSTAGRAM_FEED_CACHE_SECONDS, DEFAULT_CACHE_SECONDS);
  const cache = globalForFeed.__ggbaInstagramFeedCache;
  const now = Date.now();

  if (cache && now < cache.expiresAt) {
    return cachedResult("live", cache);
  }

  if (configured) {
    try {
      const items = await fetchLiveFeed();
      if (items.length > 0) {
        const entry: FeedCacheEntry = {
          items: await withThumbnails(items),
          fetchedAt: now,
          expiresAt: now + cacheSeconds * 1000,
        };
        globalForFeed.__ggbaInstagramFeedCache = entry;
        return cachedResult("live", entry);
      }
    } catch (error) {
      console.error(
        "[instagram] live feed fetch failed",
        error instanceof Error ? error.message : error
      );
    }

    if (cache) return cachedResult("cache", cache);
  }

  const fallback = await withThumbnails(manualFeed());
  return {
    configured,
    source: fallback.length > 0 ? "manual" : "none",
    stale: false,
    fetchedAt: null,
    items: fallback,
  };
}
