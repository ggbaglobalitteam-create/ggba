"use client";

import ForexTicker from "@/components/layout/ForexTicker";
import WorldClock from "@/components/layout/WorldClock";

/**
 * Slim utility strip shown under the main navigation on desktop. It is hidden
 * below `lg` so the mobile header keeps its existing height.
 */
export default function HeaderWidgets() {
  return (
    <div className="container mx-auto hidden max-w-[1400px] px-6 lg:block">
      <div className="flex h-9 items-center justify-between gap-6 border-t border-white/10">
        <ForexTicker />
        <WorldClock />
      </div>
    </div>
  );
}
