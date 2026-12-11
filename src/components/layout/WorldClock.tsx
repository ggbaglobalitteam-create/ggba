"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

const offices = [
  ["Tbilisi", "Asia/Tbilisi"],
  ["Minsk", "Europe/Minsk"],
  ["Mumbai", "Asia/Kolkata"],
].map(([city, timeZone]) => ({
  city,
  format: new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }),
}));

export default function WorldClock() {
  const [now, setNow] = useState<Date>();

  useEffect(() => {
    let timer: number;
    function tick() {
      const time = new Date();
      setNow(time);
      timer = window.setTimeout(tick, 60_000 - (time.getTime() % 60_000));
    }
    tick();
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div role="group" aria-label="Office local times"
      className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5 text-xs text-slate-200 sm:gap-x-4 sm:text-sm">
      <span className="inline-flex items-center gap-1 font-semibold text-ggba-gold">
        <Clock aria-hidden="true" className="size-3.5" />
        <span className="max-[359px]:sr-only">Offices</span>
      </span>
      {offices.map(({ city, format }) => (
        <span key={city} className="inline-flex items-baseline gap-1">
          {city}
          <time className="inline-block w-[5ch] text-right font-semibold tabular-nums text-white">
            {now ? format.format(now) : "--:--"}
          </time>
        </span>
      ))}
    </div>
  );
}
