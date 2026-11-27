"use client";

import { useEffect, useState } from "react";

const OFFICES = [
  { label: "Tbilisi", timeZone: "Asia/Tbilisi" },
  { label: "Minsk", timeZone: "Europe/Minsk" },
  { label: "Kolkata", timeZone: "Asia/Kolkata" },
];

function formatTime(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export default function WorldClock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Render nothing until mounted so server and client markup match.
  if (!now) return <div className="h-full min-w-[210px]" aria-hidden />;

  return (
    <div className="flex items-center gap-3 whitespace-nowrap text-[11px] text-gray-300">
      <span className="hidden text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C6A96A] md:inline">
        Offices
      </span>
      {OFFICES.map((office) => (
        <span key={office.timeZone} className="flex items-baseline gap-1" title={office.timeZone}>
          <span className="text-gray-400">{office.label}</span>
          <span className="tabular-nums text-gray-100">{formatTime(now, office.timeZone)}</span>
        </span>
      ))}
    </div>
  );
}
