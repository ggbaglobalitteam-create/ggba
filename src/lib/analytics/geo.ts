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
  if (ip === "::1" || ip === "127.0.0.1" || ip.startsWith("localhost")) return "127.0.0.1";
  const parts = ip.split(".");
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
  }
  return ip.slice(0, 12) + "...";
}
