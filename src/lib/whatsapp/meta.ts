export function getWhatsAppApiVersion(): string {
  const raw = (
    process.env.WHATSAPP_API_VERSION ||
    process.env.WHATSAPP_GRAPH_VERSION ||
    "v25.0"
  ).trim();
  return /^v\d+\.\d+$/.test(raw) ? raw : "v25.0";
}

export function metaUrl(id: string, resource: string) {
  const version = getWhatsAppApiVersion();
  if (!/^\d+$/.test(id.trim())) {
    throw new Error("Meta WhatsApp Graph API ID is not configured");
  }
  return `https://graph.facebook.com/${version}/${id.trim()}/${resource}`;
}

export function isMetaConfigured() {
  const account = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim();
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  return Boolean(account && /^\d+$/.test(account) && token);
}

export async function metaRequest(url: string, payload?: object) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!token) throw new Error("Meta WhatsApp access token is not configured");
  const response = await fetch(url, {
    method: payload ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status, data: await response.json().catch(() => ({})) };
}
