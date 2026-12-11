"use client";

import { usePathname } from "next/navigation";
import { isPortalShellRoute } from "@/lib/portalRoutes";

export default function SiteContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const Element = isPortalShellRoute(pathname) || pathname === "/partners" ||
    pathname.startsWith("/certificate/agent/") ? "div" : "main";
  return <Element className="min-h-screen">{children}</Element>;
}
