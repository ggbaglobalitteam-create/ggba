/**
 * Normalizes a phone number into digits-only E.164 format (without leading '+')
 * as required by Meta WhatsApp Cloud API.
 */
export function normalizeWhatsAppPhone(input: string | null | undefined): string | null {
  if (!input || typeof input !== "string") return null;
  let cleaned = input.trim();
  if (!cleaned) return null;

  if (cleaned.startsWith("00")) {
    cleaned = cleaned.slice(2);
  }
  const digits = cleaned.replace(/\D/g, "");
  // E.164 numbers have 8 to 15 digits and cannot start with 0.
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

export function canApplyWhatsAppStatus(current: string, next: string): boolean {
  const order = ["QUEUED", "DISPATCHING", "ACCEPTED", "SENT", "DELIVERED", "READ"];
  if (next === "FAILED" || next === "SKIPPED") {
    return ["QUEUED", "DISPATCHING", "ACCEPTED", "SENT", "REVIEW"].includes(current);
  }
  return (
    order.indexOf(next) > Math.max(order.indexOf(current), 1) &&
    !["FAILED", "SUPPRESSED", "SKIPPED"].includes(current)
  );
}

export function whatsappSupportUrl(phone: string): string | null {
  const digits = normalizeWhatsAppPhone(phone);
  return digits ? `https://wa.me/${digits}` : null;
}
