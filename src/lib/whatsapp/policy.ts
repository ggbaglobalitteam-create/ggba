export function normalizeWhatsAppPhone(input: string | null | undefined) {
  const digits = input?.trim().replace(/[\s().-]/g, "").replace(/^(?:\+|00)/, "");
  return digits && /^[1-9]\d{7,14}$/.test(digits) && /^[+]|^00/.test(input?.trim() ?? "") ? digits : null;
}

export function canApplyWhatsAppStatus(current: string, next: string) {
  const order = ["QUEUED", "DISPATCHING", "ACCEPTED", "SENT", "DELIVERED", "READ"];
  if (next === "FAILED") return ["DISPATCHING", "ACCEPTED", "SENT", "REVIEW"].includes(current);
  return order.indexOf(next) > Math.max(order.indexOf(current), 1)
    && !["FAILED", "SUPPRESSED"].includes(current);
}

export function whatsappSupportUrl(phone: string) {
  const digits = normalizeWhatsAppPhone(phone);
  return digits ? `https://wa.me/${digits}` : null;
}
