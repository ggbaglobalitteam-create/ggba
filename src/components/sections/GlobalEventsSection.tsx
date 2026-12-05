"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, CalendarDays, Globe2, MapPin } from "lucide-react";

import type { GlobalEventItem } from "@/lib/globalEvents";

const serif = { fontFamily: "'Cormorant Garamond', Georgia, serif" };
const MAX_HOME_EVENTS = 6;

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

export default function GlobalEventsSection() {
  const [events, setEvents] = useState<GlobalEventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/events", { cache: "no-store" })
      .then(async (response) => {
        const json = await response.json().catch(() => ({}));
        if (active && Array.isArray(json.items)) setEvents(json.items);
      })
      .catch(() => {
        /* The section simply stays hidden if events cannot be loaded. */
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const shown = events.slice(0, MAX_HOME_EVENTS);

  // Nothing published by the admin yet: don't reserve a blank section.
  if (!isLoading && shown.length === 0) return null;

  return (
    <section
      className="relative bg-white py-24"
      style={{ fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif" }}
      aria-label="GGBA Global events"
    >
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/60 to-transparent" />

      <div className="container mx-auto max-w-[1400px] px-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-12 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end"
        >
          <div>
            <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-amber-500">
              <Globe2 size={14} /> GGBA Global
            </p>
            <h2 className="text-3xl font-medium text-slate-900" style={serif}>
              GLOBAL EVENTS
            </h2>
          </div>
          <Link
            href="/events"
            className="inline-flex flex-shrink-0 items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-amber-500"
          >
            View all events <ArrowRight size={14} />
          </Link>
        </motion.div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <div key={index} className="animate-pulse overflow-hidden rounded-2xl border border-slate-200">
                <div className="h-52 bg-slate-100" />
                <div className="space-y-3 p-6">
                  <div className="h-4 w-2/3 rounded bg-slate-100" />
                  <div className="h-3 w-full rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {shown.map((event, index) => (
              <motion.article
                key={event.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: Math.min(index, 5) * 0.08, duration: 0.45 }}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-amber-200 hover:shadow-[0_12px_32px_rgba(245,158,11,0.12)]"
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
                  <h3 className="mb-3 text-xl font-bold text-slate-900" style={serif}>
                    {event.title}
                  </h3>
                  {event.location ? (
                    <p className="mb-3 flex items-center gap-1.5 text-sm text-slate-500">
                      <MapPin size={14} className="flex-shrink-0 text-amber-500" />
                      {event.location}
                    </p>
                  ) : null}
                  {event.description ? (
                    <p className="mb-4 line-clamp-3 flex-grow whitespace-pre-line text-sm leading-relaxed text-slate-500">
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
                  ) : (
                    <Link
                      href="/events"
                      className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-slate-900 transition-colors hover:text-amber-600"
                    >
                      Event details
                      <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  )}
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
