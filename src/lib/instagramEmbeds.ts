import configuredUrls from "./instagramEmbeds.json";

export type InstagramEmbedItem = {
  id: string;
  permalink: string;
  embedUrl: string;
  kind: "POST" | "REEL";
};

/**
 * Manually managed real @ggba_global post/reel URLs. These are a fallback only:
 * the live feed is discovered server-side when REEFAPI_API_KEY is configured.
 * INSTAGRAM_EMBED_URLS may override the JSON list at runtime.
 */
export function getManualEmbedUrls(): string[] {
  const fromEnv = (process.env.INSTAGRAM_EMBED_URLS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return fromEnv.length > 0 ? fromEnv : configuredUrls;
}

export function normalizeInstagramUrl(value: string): InstagramEmbedItem | null {
  try {
    const url = new URL(value);
    if (!/(^|\.)instagram\.com$/i.test(url.hostname)) return null;
    if (!/^\/(p|reel|tv)\/[^/]+\/?$/i.test(url.pathname)) return null;

    const parts = url.pathname.split("/").filter(Boolean);
    const kind: InstagramEmbedItem["kind"] = parts[0].toLowerCase() === "p" ? "POST" : "REEL";
    const shortcode = parts[1];
    const permalink = `https://www.instagram.com/${parts[0].toLowerCase()}/${shortcode}/`;

    return {
      id: shortcode,
      permalink,
      embedUrl: `${permalink}embed/`,
      kind,
    };
  } catch {
    return null;
  }
}
