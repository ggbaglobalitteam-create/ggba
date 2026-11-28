"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Instagram } from "lucide-react";

const serif = { fontFamily: "'Cormorant Garamond', Georgia, serif" };
const INSTAGRAM_URL = "https://www.instagram.com/ggba_global";

type FeedItem = {
  id: string;
  caption: string;
  imageUrl: string | null;
  permalink: string;
  mediaType: string;
};

function FeedCard({ item }: { item: FeedItem }) {
  return (
    <a
      href={item.permalink}
      target="_blank"
      rel="noreferrer"
      className="group/card relative mr-4 block w-[260px] flex-shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-amber-200 hover:shadow-[0_12px_32px_rgba(245,158,11,0.16)] sm:w-[300px]"
    >
      <div className="aspect-[4/5] w-full overflow-hidden">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt={item.caption ? item.caption.slice(0, 120) : "GGBA Global Instagram post"}
            className="h-full w-full object-cover transition-transform duration-500 group-hover/card:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900">
            <Instagram className="h-10 w-10 text-amber-400" />
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/10 to-transparent" />

      <div className="absolute inset-x-0 bottom-0 p-5">
        <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-amber-400">
          <Instagram size={12} />
          {item.mediaType === "VIDEO" ? "Reel" : "@ggba_global"}
        </div>
        {item.caption ? (
          <p className="line-clamp-3 text-sm leading-snug text-white/90">{item.caption}</p>
        ) : null}
      </div>

      <span className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition-colors group-hover/card:bg-amber-500">
        <ArrowUpRight size={14} />
      </span>
    </a>
  );
}

function SkeletonCard() {
  return (
    <div className="w-[260px] flex-shrink-0 animate-pulse overflow-hidden rounded-2xl border border-slate-200 sm:w-[300px]">
      <div className="aspect-[4/5] w-full bg-slate-100" />
    </div>
  );
}

export default function InstagramFeed() {
  const [items, setItems] = useState<FeedItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/instagram")
      .then(async (response) => {
        const json = await response.json().catch(() => ({}));
        if (active && Array.isArray(json.items)) setItems(json.items);
      })
      .catch(() => {
        /* The section degrades to the follow call-to-action. */
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const looped = [...items, ...items];

  return (
    <section
      className="relative overflow-hidden bg-white py-20"
      style={{ fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif" }}
      aria-labelledby="instagram-feed-heading"
    >
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/60 to-transparent" />

      <div className="container mx-auto mb-10 max-w-[1400px] px-6">
        <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-amber-500">
              <Instagram size={14} /> Instagram
            </p>
            <h2
              id="instagram-feed-heading"
              className="text-4xl font-bold tracking-tight text-slate-900 md:text-5xl"
              style={serif}
            >
              Latest from @ggba_global
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-500">
              Moments from our offices, events, university visits and student journeys around the world.
            </p>
          </div>

          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex flex-shrink-0 items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-amber-500"
          >
            <Instagram size={15} /> Follow us
          </a>
        </div>
      </div>

      {isLoading ? (
        <div className="flex gap-4 overflow-hidden px-6">
          {[0, 1, 2, 3].map((index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : items.length > 0 ? (
        <div className="relative overflow-hidden">
          <div className="pointer-events-none absolute bottom-0 left-0 top-0 z-10 w-16 bg-gradient-to-r from-white to-transparent sm:w-24" />
          <div className="pointer-events-none absolute bottom-0 right-0 top-0 z-10 w-16 bg-gradient-to-l from-white to-transparent sm:w-24" />

          <div className="group flex w-max items-stretch pl-4 [animation:ig-marquee_45s_linear_infinite] hover:[animation-play-state:paused] focus-within:[animation-play-state:paused]">
            {looped.map((item, index) => (
              <FeedCard key={`${item.id}-${index}`} item={item} />
            ))}
          </div>
        </div>
      ) : (
        <div className="container mx-auto max-w-[1400px] px-6">
          <div className="flex flex-col items-center justify-between gap-5 rounded-2xl border border-slate-200 bg-slate-50 px-8 py-10 text-center sm:flex-row sm:text-left">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-500">
                <Instagram size={22} />
              </div>
              <div>
                <p className="font-semibold text-slate-900">See our latest posts on Instagram</p>
                <p className="mt-1 text-sm text-slate-500">
                  Photos and reels from GGBA Global events and student success stories.
                </p>
              </div>
            </div>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex flex-shrink-0 items-center gap-2 rounded-full border border-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-900 hover:text-white"
            >
              Open @ggba_global <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      )}

      <style>{`
        @keyframes ig-marquee {
          0% {
            transform: translateX(0);
          }
          100% {
            transform: translateX(-50%);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .group[class*="ig-marquee"] {
            animation: none !important;
          }
        }
      `}</style>
    </section>
  );
}
