export const COUNTRY_NAMES: Record<string, string> = {
  GE: "Georgia",
  IN: "India",
  BY: "Belarus",
  PL: "Poland",
  GB: "United Kingdom",
  US: "United States",
  DE: "Germany",
  FR: "France",
  AE: "United Arab Emirates",
  CA: "Canada",
  AU: "Australia",
  RU: "Russia",
  UA: "Ukraine",
  KZ: "Kazakhstan",
  UZ: "Uzbekistan",
  BD: "Bangladesh",
  PK: "Pakistan",
  NP: "Nepal",
  LK: "Sri Lanka",
  NG: "Nigeria",
  KE: "Kenya",
  GH: "Ghana",
  ZA: "South Africa",
  TR: "Turkey",
  SA: "Saudi Arabia",
  QA: "Qatar",
  OM: "Oman",
  KW: "Kuwait",
  SG: "Singapore",
  MY: "Malaysia",
  DEV: "Local Development",
};

type HeaderReader = { get(name: string): string | null };

export type RequestGeo = {
  countryCode: string | null;
  country: string | null;
  city: string | null;
  region: string | null;
  source: "cloudflare" | "vercel" | "netlify" | "proxy" | "local" | "unknown";
};

function validCountryCode(value: string | null | undefined): string | null {
  if (!value) return null;
  const upper = value.trim().toUpperCase();
  if (upper === "DEV") return upper;
  return /^[A-Z]{2}$/.test(upper) ? upper : null;
}

export function countryDisplayName(
  code?: string | null,
  fallback?: string | null
): string | null {
  const normalized = validCountryCode(code);
  if (!normalized) return fallback?.trim() || null;
  if (normalized === "DEV") return "Local Development";
  if (normalized === "XX") return "Unknown Location";
  if (COUNTRY_NAMES[normalized]) return COUNTRY_NAMES[normalized];
  try {
    const display = new Intl.DisplayNames(["en"], { type: "region" }).of(normalized);
    if (display && display !== normalized) return display;
  } catch {
    // Older runtimes may not support Intl.DisplayNames for regions.
  }
  return fallback?.trim() || normalized;
}

function decodeJsonObject(value: string): Record<string, unknown> | null {
  const parse = (raw: string) => {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };

  // Netlify normally sends plain JSON here, but some proxies base64-encode it.
  return parse(value) ?? parse(Buffer.from(value, "base64").toString("utf8"));
}

function netlifyGeo(headers: HeaderReader): {
  countryCode: string | null;
  country: string | null;
  city: string | null;
  region: string | null;
} {
  const raw = headers.get("x-nf-geo");
  if (!raw) return { countryCode: null, country: null, city: null, region: null };
  const geo = decodeJsonObject(raw);
  if (!geo) return { countryCode: null, country: null, city: null, region: null };

  const country = geo.country && typeof geo.country === "object"
    ? (geo.country as Record<string, unknown>)
    : {};
  const subdivision = geo.subdivision && typeof geo.subdivision === "object"
    ? (geo.subdivision as Record<string, unknown>)
    : {};

  return {
    countryCode: typeof country.code === "string" ? country.code : null,
    country: typeof country.name === "string" ? country.name : null,
    city: typeof geo.city === "string" ? geo.city : null,
    region:
      typeof subdivision.name === "string"
        ? subdivision.name
        : typeof subdivision.code === "string"
          ? subdivision.code
          : null,
  };
}

function firstText(headers: HeaderReader, names: string[]): string | null {
  for (const name of names) {
    const value = headers.get(name);
    if (value && value.trim().length > 0) return value.trim();
  }
  return null;
}

export function getRequestIp(headers: HeaderReader): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  return (
    firstText(headers, [
      "cf-connecting-ip",
      "x-nf-client-connection-ip",
      "x-real-ip",
      "x-client-ip",
    ]) ||
    forwarded ||
    "127.0.0.1"
  );
}

export function isLocalIp(ip: string): boolean {
  const value = ip.trim().toLowerCase();
  return (
    value === "::1" ||
    value === "127.0.0.1" ||
    value === "::ffff:127.0.0.1" ||
    value === "localhost" ||
    value.startsWith("127.") ||
    value.startsWith("10.") ||
    value.startsWith("192.168.") ||
    value.startsWith("fc") ||
    value.startsWith("fd") ||
    value.startsWith("fe80:") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(value)
  );
}

/**
 * Reads visitor geography from the headers supplied by the hosting proxy.
 * Netlify (`x-nf-geo` / `x-country`), Vercel and Cloudflare are all supported.
 * Requests from private/local IPs are labelled DEV instead of being left blank.
 */
export function extractRequestGeo(headers: HeaderReader): RequestGeo {
  const nf = netlifyGeo(headers);
  const cfCode = validCountryCode(headers.get("cf-ipcountry"));
  const vercelCode = validCountryCode(headers.get("x-vercel-ip-country"));
  const nfCode = validCountryCode(nf.countryCode);
  const proxyCode = validCountryCode(
    firstText(headers, ["x-country", "x-country-code", "x-geo-country"])
  );

  const code = cfCode ?? vercelCode ?? nfCode ?? proxyCode;
  const city =
    firstText(headers, ["x-vercel-ip-city", "x-city"]) ||
    nf.city ||
    null;
  const region =
    firstText(headers, ["x-vercel-ip-country-region", "x-region"]) ||
    nf.region ||
    null;

  const source: RequestGeo["source"] = cfCode
    ? "cloudflare"
    : vercelCode
      ? "vercel"
      : nfCode
        ? "netlify"
        : proxyCode
          ? "proxy"
          : "unknown";

  if (code) {
    return {
      countryCode: code,
      country: countryDisplayName(code, nf.country),
      city,
      region,
      source,
    };
  }

  const ip = getRequestIp(headers);
  if (isLocalIp(ip)) {
    return {
      countryCode: "DEV",
      country: "Local Development",
      city: city || "Localhost",
      region: region || "Development",
      source: "local",
    };
  }

  return {
    countryCode: "XX",
    country: "Unknown Location",
    city,
    region,
    source: "unknown",
  };
}

export function getCountryFlag(code?: string | null): string {
  if (!code || code === "DEV" || code === "XX" || code === "UNKNOWN") return "🌐";
  const upper = code.toUpperCase();
  if (upper.length !== 2) return "🌐";
  try {
    const codePoints = [
      127397 + upper.charCodeAt(0),
      127397 + upper.charCodeAt(1),
    ];
    return String.fromCodePoint(...codePoints);
  } catch {
    return "🌐";
  }
}

export function parseUserAgent(ua: string) {
  let device = "Desktop";
  let browser = "Other";
  let os = "Other";

  const lower = ua.toLowerCase();

  // Device
  if (/mobile|iphone|ipod|android.*mobile|windows phone/i.test(lower)) {
    device = "Mobile";
  } else if (/tablet|ipad|android(?!.*mobile)/i.test(lower)) {
    device = "Tablet";
  }

  // OS
  if (/windows/i.test(lower)) os = "Windows";
  else if (/macintosh|mac os x/i.test(lower)) os = "macOS";
  else if (/iphone|ipad|ipod/i.test(lower)) os = "iOS";
  else if (/android/i.test(lower)) os = "Android";
  else if (/linux/i.test(lower)) os = "Linux";

  // Browser
  if (/edg/i.test(lower)) browser = "Edge";
  else if (/chrome|crios/i.test(lower)) browser = "Chrome";
  else if (/firefox|fxios/i.test(lower)) browser = "Firefox";
  else if (/safari/i.test(lower) && !/chrome|crios/i.test(lower)) browser = "Safari";
  else if (/opr\//i.test(lower)) browser = "Opera";

  return { device, browser, os };
}

export function maskIp(ip?: string | null): string {
  if (!ip) return "Unknown";
  if (isLocalIp(ip)) return "Local network";
  const parts = ip.split(".");
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
  }
  return ip.slice(0, 12) + "...";
}
