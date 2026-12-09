export function getSafePortalRedirect(target: string | null): string | null {
  if (!target?.startsWith("/portal/")) return null;
  const base = "https://portal.invalid";
  const url = new URL(target, base);
  if (url.origin !== base || !url.pathname.startsWith("/portal/")) return null;
  return url.pathname + url.search + url.hash;
}
