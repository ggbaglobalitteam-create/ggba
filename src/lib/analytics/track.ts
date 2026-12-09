import type { AnalyticsEventName } from "@/lib/analytics/events";
import type { AgentBlocker } from "@/lib/analytics/agentFunnelEvents";

const VISITOR_KEY = "ggba_vid";
const SESSION_KEY = "ggba_analytics_session";
const SESSION_ACTIVITY_KEY = "ggba_analytics_session_at";

/** A visitor session ends after 30 minutes without a recorded event. */
export const SESSION_GAP_MS = 30 * 60 * 1000;

function fallbackId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Stable anonymous visitor id used by both page-view and funnel tracking so the
 * two reports can describe the same audience.
 */
export function getAnalyticsVisitorId(): string {
  if (typeof window === "undefined") return "server";
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? `v_${crypto.randomUUID()}`
        : `v_${Math.random().toString(36).slice(2, 11)}_${Date.now().toString(36)}`;
    window.localStorage.setItem(VISITOR_KEY, generated);
    return generated;
  } catch {
    return fallbackId("v");
  }
}

type StoredSession = { id: string; lastAt: number };

function readStoredSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const activity = Number(window.localStorage.getItem(SESSION_ACTIVITY_KEY) ?? 0) || 0;

    try {
      const parsed = JSON.parse(raw) as { id?: unknown; lastAt?: unknown };
      if (typeof parsed?.id === "string" && parsed.id.length >= 8) {
        return { id: parsed.id, lastAt: Number(parsed.lastAt) || activity };
      }
    } catch {
      // Legacy value was a plain string; keep it and apply the activity stamp.
    }

    return raw.length >= 8 ? { id: raw, lastAt: activity } : null;
  } catch {
    return null;
  }
}

function saveSession(session: StoredSession) {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    window.localStorage.setItem(SESSION_ACTIVITY_KEY, String(session.lastAt));
  } catch {
    // Storage can be unavailable in private mode; the fallback id still works.
  }
}

/**
 * Returns a session id that expires after 30 minutes of inactivity. The old
 * implementation reused one id forever, which made "sessions" equal devices.
 */
export function getAnalyticsSessionId(): string {
  if (typeof window === "undefined") return "server";

  const now = Date.now();
  try {
    const existing = readStoredSession();
    if (existing && now - existing.lastAt < SESSION_GAP_MS) {
      saveSession({ id: existing.id, lastAt: now });
      return existing.id;
    }
    const id = fallbackId("s");
    saveSession({ id, lastAt: now });
    return id;
  } catch {
    return fallbackId("s");
  }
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
    sessionId: getAnalyticsSessionId(),
    visitorId: getAnalyticsVisitorId(),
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


export function trackAgentBlocker(applicationId: string | undefined, reason: AgentBlocker, step?: number) {
  if (!applicationId) return;
  track("agent_application_activity", {
    kind: "blocked", applicationId, reason, ...(step === undefined ? {} : { step }),
  });
}
