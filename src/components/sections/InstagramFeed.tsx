"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Instagram, Play, X } from "lucide-react";

import type { InstagramFeedItem } from "@/lib/instagramFeed";

declare global {
  interface Window {
    instgrm?: { Embeds?: { process?: () => void } };
  }
}

const INSTAGRAM_URL = "https://www.instagram.com/ggba_global";

function isVideo(item: InstagramFeedItem) {
  return item.mediaType === "VIDEO";
}

function CardMedia({ item }: { item: InstagramFeedItem }) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">(
    item.thumbnailUrl ? "loading" : "error"
  );

  useEffect(() => {
    setStatus(item.thumbnailUrl ? "loading" : "error");
  }, [item.thumbnailUrl]);

  if (!item.thumbnailUrl || status === "error") {
    return (
      <span className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-800">
        <Instagram className="h-9 w-9 text-amber-400/90" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/45">
          Preview unavailable
        </span>
      </span>
    );
  }

  return (
    <>
      {status === "loading" ? (
        <span className="absolute inset-0 z-10 animate-pulse bg-gradient-to-br from-slate-200 via-white to-slate-200" />
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={item.thumbnailUrl}
        alt={item.caption ? item.caption.slice(0, 120) : "GGBA Global Instagram post"}
        onLoad={() => setStatus("loaded")}
        onError={() => setStatus("error")}
        className={`h-full w-full object-cover transition-all duration-700 group-hover/card:scale-105 ${
          status === "loaded" ? "opacity-100" : "opacity-0"
        }`}
        loading="lazy"
      />
    </>
  );
}

function FeedCard({
  item,
  onOpen,
}: {
  item: InstagramFeedItem;
  onOpen: (item: InstagramFeedItem) => void;
}) {
  const video = isVideo(item);

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="group/card relative mr-4 block w-[260px] flex-shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-amber-200 hover:shadow-[0_12px_32px_rgba(245,158,11,0.16)] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:w-[300px]"
      aria-label={video ? `Play reel: ${item.caption || "GGBA Global"}` : `View post: ${item.caption || "GGBA Global"}`}
    >
      <span className="relative block aspect-[4/5] w-full overflow-hidden">
        <CardMedia item={item} />
      </span>

      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/10 to-transparent" />

      <span className="absolute inset-x-0 bottom-0 block p-5">
        <span className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-amber-400">
          <Instagram size={12} />
          {video ? "Reel" : "@ggba_global"}
        </span>
        {item.caption ? (
          <span className="line-clamp-3 block text-sm leading-snug text-white/90">{item.caption}</span>
        ) : null}
      </span>

      {video ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-lg transition-transform duration-300 group-hover/card:scale-110">
            <Play size={20} fill="currentColor" className="ml-0.5" />
          </span>
        </span>
      ) : null}

      <span className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition-colors group-hover/card:bg-amber-500">
        <ArrowUpRight size={14} />
      </span>
    </button>
  );
}

function SkeletonCard() {
  return (
    <div className="mr-4 w-[260px] flex-shrink-0 overflow-hidden rounded-2xl border border-slate-200 sm:w-[300px]">
      <div className="ig-shimmer flex aspect-[4/5] w-full items-center justify-center bg-gradient-to-br from-slate-100 via-white to-slate-100">
        <Instagram className="h-9 w-9 text-slate-300" />
      </div>
    </div>
  );
}

function FeedModal({ item, onClose }: { item: InstagramFeedItem; onClose: () => void }) {
  const [html, setHtml] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const holderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setHtml(null);
    setIsLoading(true);

    fetch(`/api/instagram/embed?url=${encodeURIComponent(item.permalink)}`, { cache: "no-store" })
      .then(async (response) => {
        const json = await response.json().catch(() => ({}));
        if (active && typeof json.html === "string") setHtml(json.html);
      })
      .catch(() => {
        /* The iframe fallback below still renders the post. */
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [item.permalink]);

  useEffect(() => {
    if (!html) return;

    const process = () => window.instgrm?.Embeds?.process?.();
    if (window.instgrm?.Embeds?.process) {
      process();
      return;
    }

    if (document.querySelector("script[data-ig-embed]")) return;
    const script = document.createElement("script");
    script.src = "https://www.instagram.com/embed.js";
    script.async = true;
    script.dataset.igEmbed = "true";
    script.onload = process;
    document.head.appendChild(script);
  }, [html]);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={item.caption || "GGBA Global Instagram post"}
      onClick={onClose}
    >
      <div className="relative w-full max-w-[620px]" onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          className="absolute -top-11 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-amber-500"
          aria-label="Close post"
        >
          <X size={18} />
        </button>

        <div className="max-h-[76vh] overflow-y-auto rounded-2xl bg-white p-3 shadow-2xl sm:p-5">
          {isLoading ? (
            <div className="mx-auto aspect-[4/5] w-full max-w-[540px] animate-pulse rounded-xl bg-slate-100" />
          ) : html ? (
            <div ref={holderRef} className="mx-auto flex max-w-[540px] justify-center" dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <iframe
              src={item.embedUrl}
              title="Instagram post from @ggba_global"
              className="mx-auto h-[70vh] w-full max-w-[540px] rounded-xl border-0"
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              loading="eager"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )}
        </div>

        <div className="mt-4 flex flex-col gap-3 text-white sm:flex-row sm:items-center sm:justify-between">
          <p className="line-clamp-2 text-sm text-white/80">
            {item.caption || "Moments from GGBA Global"}
          </p>
          <a
            href={item.permalink}
            target="_blank"
            rel="noreferrer"
            className="inline-flex flex-shrink-0 items-center gap-2 rounded-full border border-white/30 px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-colors hover:border-amber-400 hover:text-amber-300"
          >
            <Instagram size={13} /> View on Instagram
          </a>
        </div>
      </div>
    </div>
  );
}

export default function InstagramFeed() {
  const [items, setItems] = useState<InstagramFeedItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeItem, setActiveItem] = useState<InstagramFeedItem | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/instagram", { cache: "no-store" })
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
      aria-label="Latest from @ggba_global"
    >
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/60 to-transparent" />

      <div className="container mx-auto mb-10 max-w-[1400px] px-6">
        <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-amber-500">
              <Instagram size={14} /> Instagram
            </p>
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
              <FeedCard key={`${item.id}-${index}`} item={item} onOpen={setActiveItem} />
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

      {activeItem ? <FeedModal item={activeItem} onClose={() => setActiveItem(null)} /> : null}

      <style
        dangerouslySetInnerHTML={{
          __html: `
        @keyframes ig-marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @keyframes ig-shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        .ig-shimmer {
          background-size: 200% 100%;
          animation: ig-shimmer 1.6s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .group[class*="ig-marquee"] { animation: none !important; }
          .ig-shimmer { animation: none !important; }
        }
      `,
        }}
      />
    </section>
  );
}
