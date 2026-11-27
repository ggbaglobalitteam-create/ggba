import type { AnalyticsEventName } from "@/lib/analytics/events";

const SESSION_KEY = "ggba_analytics_session";

function readSessionId(): string {
  if (typeof window === "undefined") return "server";
  try {
    const existing = window.localStorage.getItem(SESSION_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(SESSION_KEY, generated);
    return generated;
  } catch {
    return `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getAnalyticsSessionId(): string {
  return readSessionId();
}

/**
 * Fire-and-forget analytics. Never throws and never blocks the UI; failures are
 * swallowed because analytics must not break a user journey.
 */
export function track(
  name: AnalyticsEventName,
  properties: Record<string, string | number | boolean> = {}
) {
  if (typeof window === "undefined") return;

  const payload = JSON.stringify({
    name,
    sessionId: readSessionId(),
    path: window.location.pathname,
    properties,
  });

  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/analytics/collect", blob)) return;
    }
  } catch {
    // fall through to fetch
  }

  void fetch("/api/analytics/collect", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => undefined);
}
