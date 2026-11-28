"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, CalendarDays, Globe2, Instagram, MapPin } from "lucide-react";

import type { GlobalEventItem } from "@/lib/globalEvents";

const serif = { fontFamily: "'Cormorant Garamond', Georgia, serif" };
const INSTAGRAM_URL = "https://www.instagram.com/ggba_global";

function formatDateRange(event: GlobalEventItem) {
  if (!event.startsAt) return "Date to be announced";
  const start = new Date(event.startsAt);
  const startLabel = start.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  if (!event.endsAt) return startLabel;
  const end = new Date(event.endsAt);
  if (end.toDateString() === start.toDateString()) {
    return `${startLabel} · ${start.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
  }
  return `${startLabel} – ${end.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;
}

export default function GlobalEventsPage() {
  const [events, setEvents] = useState<GlobalEventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/events", { cache: "no-store" })
      .then(async (response) => {
        const json = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(json?.error || "Could not load events");
        if (active) setEvents(Array.isArray(json.items) ? json.items : []);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load events");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sorted = useMemo(
    () =>
      [...events].sort((a, b) => {
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
        return (b.startsAt ? new Date(b.startsAt).getTime() : 0) - (a.startsAt ? new Date(a.startsAt).getTime() : 0);
      }),
    [events]
  );

  return (
    <div
      className="flex min-h-screen w-full flex-col bg-white pt-24 text-slate-900"
      style={{ fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif" }}
    >
      {/* ── HERO ── */}
      <section className="relative overflow-hidden bg-slate-900 py-24">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_60%_40%,rgba(251,191,36,0.07),transparent)]" />
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23ffffff' fill-opacity='0.03'%3E%3Ccircle cx='1.5' cy='1.5' r='1.5'/%3E%3C/g%3E%3C/svg%3E\")",
          }}
        />
        <div className="pointer-events-none absolute right-[5%] top-[10%] h-72 w-72 rounded-full border border-amber-400/10" />
        <div className="pointer-events-none absolute right-[5%] top-[10%] h-48 w-48 translate-x-12 translate-y-12 rounded-full border border-amber-400/[0.07]" />

        <div className="relative container mx-auto max-w-[1200px] px-6">
          <div className="max-w-2xl">
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-amber-400"
            >
              <Globe2 size={14} /> GGBA Global
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08 }}
              className="mb-5 text-5xl font-bold leading-tight tracking-tight text-white md:text-6xl"
              style={serif}
            >
              Global Events
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.18 }}
              className="text-lg leading-relaxed text-white/70"
            >
              Expos, fairs, university visits and community meet-ups across the regions we serve. Details are
              published here by the GGBA Global team.
            </motion.p>
          </div>
        </div>
      </section>

      {/* ── EVENTS ── */}
      <section className="relative bg-white py-20">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/60 to-transparent" />
        <div className="container mx-auto max-w-[1200px] px-6">
          {isLoading ? (
            <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((index) => (
                <div key={index} className="animate-pulse overflow-hidden rounded-2xl border border-slate-200">
                  <div className="h-52 bg-slate-100" />
                  <div className="space-y-3 p-6">
                    <div className="h-4 w-2/3 rounded bg-slate-100" />
                    <div className="h-3 w-full rounded bg-slate-100" />
                    <div className="h-3 w-5/6 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-red-100 bg-red-50 px-6 py-10 text-center text-sm text-red-700">
              {error}
            </div>
          ) : sorted.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-20 text-center">
              <CalendarDays className="mx-auto mb-4 h-10 w-10 text-amber-500" />
              <h2 className="mb-2 text-2xl font-bold text-slate-900" style={serif}>
                No events announced yet
              </h2>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-500">
                Upcoming GGBA Global events will appear here. Follow us on Instagram for the latest
                announcements in the meantime.
              </p>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noreferrer"
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-amber-500"
              >
                <Instagram size={15} /> Follow @ggba_global
              </a>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
              {sorted.map((event, index) => (
                <motion.article
                  key={event.id}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: Math.min(index, 5) * 0.08, duration: 0.5 }}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-amber-200 hover:shadow-[0_12px_40px_rgba(245,158,11,0.12)]"
                >
                  <div className="relative h-52 overflow-hidden bg-slate-100">
                    {event.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={event.imageUrl}
                        alt={event.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 to-amber-50">
                        <CalendarDays className="h-10 w-10 text-amber-400" />
                      </div>
                    )}
                    <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-slate-900/85 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur">
                      <CalendarDays size={12} className="text-amber-400" />
                      {formatDateRange(event)}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-6">
                    {event.country ? (
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-amber-500">
                        {event.country}
                      </p>
                    ) : null}
                    <h2 className="mb-3 text-xl font-bold text-slate-900" style={serif}>
                      {event.title}
                    </h2>
                    {event.location ? (
                      <p className="mb-3 flex items-center gap-1.5 text-sm text-slate-500">
                        <MapPin size={14} className="flex-shrink-0 text-amber-500" />
                        {event.location}
                      </p>
                    ) : null}
                    {event.description ? (
                      <p className="mb-4 flex-grow whitespace-pre-line text-sm leading-relaxed text-slate-500">
                        {event.description}
                      </p>
                    ) : (
                      <div className="flex-grow" />
                    )}

                    {event.linkUrl ? (
                      <a
                        href={event.linkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-slate-900 transition-colors hover:text-amber-600"
                      >
                        Event details
                        <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                      </a>
                    ) : null}
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
