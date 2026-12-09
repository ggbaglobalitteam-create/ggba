/**
 * Centralized WhatsApp Business & Support Configuration.
 *
 * Strictly reads the support number from environment variables
 * (`NEXT_PUBLIC_SUPPORT_WHATSAPP_NUMBER` or `SUPPORT_WHATSAPP_NUMBER`)
 * with NO hardcoded production/client fallback number in source code.
 */

/**
 * Returns digits-only E.164 support phone number (without leading '+')
 * suitable for `https://wa.me/<digits>`, or `""` if not configured.
 */
export function getSupportWhatsAppNumber(overrideNumber?: string | null): string {
  const raw =
    overrideNumber ||
    process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP_NUMBER ||
    process.env.SUPPORT_WHATSAPP_NUMBER ||
    "";
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 8 ? digits : "";
}

/**
 * Human-readable display format for UI labels, or `""` if unconfigured.
 */
export function getSupportWhatsAppDisplay(overrideNumber?: string | null): string {
  const num = getSupportWhatsAppNumber(overrideNumber);
  if (!num) return "";
  return `+${num}`;
}

/**
 * Builds a universal `https://wa.me/...` deep link that opens in:
 * - Regular personal WhatsApp Messenger
 * - WhatsApp Business App
 * - WhatsApp Web / Desktop
 *
 * Returns `""` if no support or target phone number is configured.
 */
export function buildWhatsAppChatUrl(message?: string, phone?: string | null): string {
  const target = getSupportWhatsAppNumber(phone);
  if (!target) return "";
  const base = `https://wa.me/${target}`;
  const trimmed = message?.trim();
  if (!trimmed) return base;
  return `${base}?text=${encodeURIComponent(trimmed)}`;
}

/**
 * Checks whether GGBA support desk is currently within live hours
 * (Mon–Fri, 10:00–18:00 Georgia Standard Time / Asia/Tbilisi).
 */
export function isSupportDeskOnline(now: Date = new Date()): boolean {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Tbilisi",
      weekday: "short",
      hour: "numeric",
      hour12: false,
    }).formatToParts(now);

    const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
    const hourStr = parts.find((p) => p.type === "hour")?.value ?? "0";
    const hour = Number.parseInt(hourStr, 10);

    const isWeekday = ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(weekday);
    return isWeekday && hour >= 10 && hour < 18;
  } catch {
    return true;
  }
}
