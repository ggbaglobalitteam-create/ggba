/**
 * Business-facing labels for analytics. Raw paths and hosts stay available in
 * tooltips / expanded details; the primary UI uses these labels.
 */

const EXACT_PAGE_LABELS: Record<string, string> = {
  "/": "Homepage",
  "/events": "Global Events",
  "/partners": "Partner Directory",
  "/track-application": "Track Application",
  "/auth/reset-password": "Reset Password",
  "/pages/about-ggba-global": "About GGBA Global",
  "/pages/contact": "Contact",
  "/pages/international-application-centre": "International Application Centre",
  "/pages/llc-ggba-global": "LLC GGBA Global",
  "/pages/mbbs-md": "MBBS / MD",
  "/pages/privacy-policy": "Privacy Policy",
  "/pages/s-b-georgia-llc": "S-B Georgia LLC",
  "/pages/terms-and-conditions": "Terms and Conditions",
  "/portal": "Portal Home",
  "/portal/login": "Login Page",
  "/portal/register": "Registration Page",
  "/portal/reset-password": "Reset Password",
  "/portal/verify-otp": "Email Verification",
  "/portal/admin": "Admin Overview",
  "/portal/admin/dashboard": "Admin Dashboard",
  "/portal/admin/analytics": "Analytics",
  "/portal/admin/applications": "Applications",
  "/portal/admin/emails": "Email Broadcast",
  "/portal/admin/events": "Global Events Management",
  "/portal/admin/faq": "Assistant Questions",
  "/portal/admin/form-configs": "Form Configuration",
  "/portal/admin/marketing": "Marketing Management",
  "/portal/admin/organizations": "Organizations",
  "/portal/admin/payments": "Payments",
  "/portal/admin/profile": "My Profile",
  "/portal/admin/tutorials": "Manage Videos",
  "/portal/admin/users": "User Management",
  "/portal/admin/users/new": "Create User",
  "/portal/admin/whatsapp": "WhatsApp Communications",
  "/portal/agent": "Agent Portal",
  "/portal/agent/applicants": "My Applicants",
  "/portal/agent/applicants/new": "New Application",
  "/portal/agent/booking": "Book Appointment",
  "/portal/agent/certificate": "Agent Certificate",
  "/portal/agent/complete-profile": "Complete Agent Profile",
  "/portal/agent/dashboard": "Agent Dashboard",
  "/portal/agent/marketing": "Marketing Resources",
  "/portal/agent/notifications": "Notifications",
  "/portal/agent/payment": "Agent Payment",
  "/portal/agent/profile": "Agent Profile",
  "/portal/agent/rewards": "Rewards",
  "/portal/agent/upload-documents": "Upload Documents",
  "/portal/agent/upload-documents/self": "Upload Own Documents",
  "/portal/applicant": "Applicant Portal",
  "/portal/applicant/application-form": "Application Form",
  "/portal/applicant/booking": "Book Appointment",
  "/portal/applicant/dashboard": "Applicant Dashboard",
  "/portal/applicant/messages": "Messages",
  "/portal/applicant/payment": "Applicant Payment",
  "/portal/applicant/profile": "Applicant Profile",
  "/portal/applicant/status": "Application Status",
  "/portal/applicant/upload-documents": "Applicant Documents",
  "/portal/assignments": "Assigned Work",
  "/portal/institution": "Institution Portal",
  "/portal/tutorials": "Tutorials",
};

function titleCase(value: string) {
  return value
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Turns a config key like `georgia-student-visa` into a readable label. */
export function humanizeKey(value: string) {
  return titleCase(value) || value;
}

export function normalizePath(input: string | null | undefined): string {
  if (!input) return "/";
  let path = input.split("#")[0].split("?")[0].trim();
  if (!path.startsWith("/")) {
    try {
      path = new URL(input).pathname;
    } catch {
      path = `/${path}`;
    }
  }
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path || "/";
}

/** Human-readable page name for a raw URL path. */
export function pageLabel(input: string | null | undefined): string {
  const path = normalizePath(input);
  if (EXACT_PAGE_LABELS[path]) return EXACT_PAGE_LABELS[path];

  const dynamicPatterns: Array<[RegExp, string]> = [
    [/^\/portal\/admin\/applications\/[^/]+$/, "Application Details"],
    [/^\/portal\/admin\/users\/[^/]+$/, "User Profile"],
    [/^\/portal\/agent\/applicants\/[^/]+$/, "Applicant Case"],
    [/^\/portal\/agent\/upload-documents\/[^/]+$/, "Document Upload"],
    [/^\/certificate\/agent\/[^/]+$/, "Agent Certificate"],
  ];
  for (const [pattern, label] of dynamicPatterns) {
    if (pattern.test(path)) return label;
  }

  const cleaned = path
    .replace(/^\/portal\/(admin|agent|applicant)\/?/, "")
    .replace(/^\/pages\//, "")
    .replace(/^\/+|\/+$/g, "");

  if (!cleaned) return "Homepage";

  const segments = cleaned
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      if (/^[a-z0-9]{16,}$/i.test(segment) || /^\d+$/.test(segment)) return "Details";
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });

  const label = titleCase(segments.join(" "));
  return label || "Unknown Page";
}

export function trafficCategoryForPath(path: string | null | undefined): "public" | "portal" {
  return normalizePath(path).startsWith("/portal") ? "portal" : "public";
}

export type TrafficSource = { key: string; label: string };

const SOURCE_RULES: Array<[RegExp, string, string]> = [
  [/google/i, "google", "Google"],
  [/bing/i, "bing", "Bing"],
  [/duckduckgo/i, "duckduckgo", "DuckDuckGo"],
  [/yahoo/i, "yahoo", "Yahoo"],
  [/facebook|fb\.com|fb\.me/i, "facebook", "Facebook"],
  [/instagram/i, "instagram", "Instagram"],
  [/linkedin|lnkd\.in/i, "linkedin", "LinkedIn"],
  [/twitter|t\.co|x\.com/i, "x", "X (Twitter)"],
  [/youtube|youtu\.be/i, "youtube", "YouTube"],
  [/whatsapp|wa\.me/i, "whatsapp", "WhatsApp"],
  [/telegram|t\.me/i, "telegram", "Telegram"],
  [/reddit/i, "reddit", "Reddit"],
  [/pinterest/i, "pinterest", "Pinterest"],
  [/tiktok/i, "tiktok", "TikTok"],
  [/chatgpt|openai/i, "chatgpt", "ChatGPT"],
  [/mail\.google|outlook\.live|mail\.yandex|gmail/i, "email", "Email"],
];

/** Groups raw referrer URLs into a small, business-readable source list. */
export function trafficSource(referrer: string | null | undefined): TrafficSource {
  if (!referrer || !referrer.trim()) return { key: "direct", label: "Direct" };

  const raw = referrer.trim();
  const lower = raw.toLowerCase();
  if (lower.startsWith("android-app://")) {
    if (lower.includes("gm") || lower.includes("mail")) return { key: "email", label: "Email" };
    return { key: "app", label: "Mobile app" };
  }

  for (const [pattern, key, label] of SOURCE_RULES) {
    if (pattern.test(lower)) return { key, label };
  }

  let host = "";
  try {
    host = new URL(raw).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    host = raw.replace(/^https?:\/\//i, "").split("/")[0].replace(/^www\./i, "").toLowerCase();
  }

  if (!host) return { key: "other", label: "Other referral" };
  const isInternalHost =
    /(^|\.)ggba([.-]|$)/i.test(host) ||
    host === "localhost" ||
    host.startsWith("127.") ||
    host.endsWith(".netlify.app") ||
    host.endsWith(".vercel.app");
  if (isInternalHost) {
    return { key: "internal", label: "Internal navigation" };
  }
  return { key: host, label: titleCase(host.split(".")[0] || host) };
}
