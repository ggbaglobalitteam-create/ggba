/**
 * Shared helper for Netlify Scheduled Functions.
 *
 * Netlify scheduled functions cannot send request headers, so they call the
 * existing (Bearer-protected) App Router cron endpoints using CRON_SECRET.
 */
export async function invokeCronRoute(route: string, label: string): Promise<void> {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    throw new Error(`CRON_SECRET is missing; cannot run ${label}`);
  }

  // Netlify sets URL for the published site. NEXTAUTH_URL is a fallback for
  // local/manual invocation.
  const siteUrl = process.env.URL || process.env.NEXTAUTH_URL;
  if (!siteUrl) {
    throw new Error(`URL/NEXTAUTH_URL is missing; cannot run ${label}`);
  }

  const url = new URL(route, siteUrl);
  const response = await fetch(url, {
    method: "GET",
    headers: { authorization: `Bearer ${secret}` },
  });
  const body = await response.text();

  if (!response.ok) {
    throw new Error(`${label} failed (${response.status}): ${body.slice(0, 500)}`);
  }

  console.log(`[cron:${label}] ${body.slice(0, 500)}`);
}
