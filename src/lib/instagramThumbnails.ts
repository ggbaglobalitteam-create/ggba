const CACHE_SECONDS = 6 * 60 * 60;

type ThumbnailCacheEntry = {
  url: string;
  fetchedAt: number;
  expiresAt: number;
};

const globalForThumbnails = globalThis as typeof globalThis & {
  __ggbaInstagramThumbnailCache?: Map<string, ThumbnailCacheEntry>;
};

function store() {
  if (!globalForThumbnails.__ggbaInstagramThumbnailCache) {
    globalForThumbnails.__ggbaInstagramThumbnailCache = new Map();
  }
  return globalForThumbnails.__ggbaInstagramThumbnailCache;
}

function decodeEntities(value: string) {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)));
}

/**
 * Reads the still-frame image from a public Instagram embed page. Meta removed
 * thumbnail_url from oEmbed in 2025 and recommends generating thumbnails from
 * the post's HTML metadata instead. Only the image URL is used.
 */
export async function getInstagramThumbnail(permalink: string): Promise<string | null> {
  const cache = store();
  const cached = cache.get(permalink);
  if (cached && Date.now() < cached.expiresAt) return cached.url;

  try {
    const response = await fetch(`${permalink}embed/`, {
      headers: {
        // Instagram serves the pre-rendered embed markup to this simple UA;
        // a full browser UA returns a JavaScript shell with no image tag.
        "user-agent": "Mozilla/5.0",
      },
      cache: "no-store",
    });

    if (!response.ok) throw new Error(`embed page HTTP ${response.status}`);
    const html = await response.text();

    const match =
      html.match(/<img[^>]+class="EmbeddedMediaImage"[^>]+src="([^"]+)"/i) ??
      html.match(/<img[^>]+src="([^"]+)"[^>]+class="EmbeddedMediaImage"/i);

    if (!match?.[1]) throw new Error("EmbeddedMediaImage not found");

    const url = decodeEntities(match[1]);
    const now = Date.now();
    cache.set(permalink, { url, fetchedAt: now, expiresAt: now + CACHE_SECONDS * 1000 });
    return url;
  } catch (error) {
    if (cached) return cached.url;
    console.error(
      "[instagram] thumbnail fetch failed",
      error instanceof Error ? error.message : error
    );
    return null;
  }
}

export async function withThumbnails<T extends { permalink: string; thumbnailUrl: string | null }>(
  items: T[]
): Promise<T[]> {
  return Promise.all(
    items.map(async (item) => {
      if (item.thumbnailUrl) return item;
      const thumbnailUrl = await getInstagramThumbnail(item.permalink);
      return { ...item, thumbnailUrl };
    })
  );
}
