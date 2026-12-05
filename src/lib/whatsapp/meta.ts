export function metaUrl(id: string, resource: string) {
  const version = process.env.WHATSAPP_API_VERSION;
  if (!version || !/^v\d+\.\d+$/.test(version) || !/^\d+$/.test(id)) {
    throw new Error("Meta WhatsApp Graph API is not configured");
  }
  return `https://graph.facebook.com/${version}/${id}/${resource}`;
}

export async function metaRequest(url: string, payload?: object) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!token) throw new Error("Meta WhatsApp access token is not configured");
  const response = await fetch(url, {
    method: payload ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  return { status: response.status, data: await response.json() };
}
