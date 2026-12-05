import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { getToken } from "next-auth/jwt";

const PUBLIC_PORTAL_PATHS = new Set([
  "/portal/login",
  "/portal/register",
  "/portal/verify-otp",
  "/portal/reset-password",
]);

// Role-scoped portal areas. Shared authenticated areas (assignments, tutorials,
// institution) are intentionally not listed and are guarded by their APIs.
const ROLE_AREA: Record<string, "applicant" | "agent" | "admin"> = {
  admin: "admin",
  agent: "agent",
  applicant: "applicant",
};

const authSecret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;

function tokenRole(token: unknown): "applicant" | "agent" | "admin" {
  const raw = typeof (token as { role?: unknown })?.role === "string"
    ? (token as { role: string }).role.toLowerCase()
    : "";
  return raw === "admin" || raw === "agent" ? raw : "applicant";
}

async function getAuthToken(req: NextRequest) {
  const forwardedProto = req.headers.get("x-forwarded-proto");
  const prefersSecureCookie = req.nextUrl.protocol === "https:" || forwardedProto === "https";

  const primary = await getToken({ req, secret: authSecret, secureCookie: prefersSecureCookie });
  if (primary) return primary;

  // Fallback for environments/proxies where protocol inference differs from cookie naming.
  return getToken({ req, secret: authSecret, secureCookie: !prefersSecureCookie });
}

export default async function middleware(req: NextRequest) {
  const { nextUrl } = req;
  const path = nextUrl.pathname;

  if (!path.startsWith("/portal")) return NextResponse.next();

  if (PUBLIC_PORTAL_PATHS.has(path)) return NextResponse.next();
  const token = await getAuthToken(req);

  if (!token) {
    const url = nextUrl.clone();
    url.pathname = "/portal/login";
    url.searchParams.set("from", path + nextUrl.search);
    return NextResponse.redirect(url);
  }

  const role = tokenRole(token);

  // If user lands on /portal, send to role dashboard
  if (path === "/portal") {
    const url = nextUrl.clone();
    url.pathname = `/portal/${role}/dashboard`;
    return NextResponse.redirect(url);
  }

  // Keep users inside the portal area for their role.
  const requiredRole = ROLE_AREA[path.split("/")[2] ?? ""];
  if (requiredRole && requiredRole !== role) {
    const url = nextUrl.clone();
    url.pathname = `/portal/${role}/dashboard`;
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/portal/:path*"],
};
