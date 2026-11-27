"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import { track } from "@/lib/analytics/track";

/**
 * Records a `page_view` event for public pages. Portal pages are intentionally
 * excluded: their traffic is already visible in the admin dashboards and the
 * public funnel is what the report measures.
 */
export default function AnalyticsListener() {
  const pathname = usePathname();
  const lastPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname) return;
    if (lastPathRef.current === pathname) return;
    lastPathRef.current = pathname;
    if (pathname.startsWith("/portal")) return;

    track("page_view", { path: pathname });
  }, [pathname]);

  return null;
}
