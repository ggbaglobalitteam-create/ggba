"use client";

import React, { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { ChevronDown, PlayCircle } from "lucide-react";

import TutorialPlayerModal from "./TutorialPlayerModal";
import TutorialVideoCard from "./TutorialVideoCard";
import TutorialVideoPlayer from "./TutorialVideoPlayer";
import { useTutorialVideos } from "./useTutorialVideos";
import { PLACEMENT_LABELS, type TutorialPlacement, type TutorialVideo } from "@/lib/tutorialTypes";

interface TutorialPlacementProps {
  placement: TutorialPlacement;
  className?: string;
  title?: string;
  max?: number;
}

function DashboardTutorials({ videos, heading, className }: {
  videos: TutorialVideo[];
  heading: string;
  className: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<string>();
  const contentId = useId();
  const headingId = useId();
  const activeVideo = videos.find((video) => video.id === selected) ?? videos[0];

  return (
    <section className={`rounded-xl border border-[#C6A96A]/30 bg-white shadow-sm ${className}`}>
      <div className="relative">
        <h2>
          <button type="button" id={headingId} aria-expanded={expanded} aria-controls={contentId}
            onClick={() => setExpanded((current) => !current)}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[#0F1B2D] hover:bg-[#F6F8FB] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#9B7430] sm:px-4">
            <PlayCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-[#927039]" />
            <span className="mr-[5.75rem] min-w-0 flex-1 truncate">{heading}</span>
            <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 motion-safe:transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
        </h2>
        <Link href="/portal/tutorials"
          className="absolute right-10 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-md px-1 py-1 text-xs font-semibold text-[#795D25] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B7430] sm:right-12">
          All Tutorials
        </Link>
      </div>
      <div id={contentId} role="region" aria-labelledby={headingId} hidden={!expanded}>
        {expanded && (
          <div className="border-t border-[#C6A96A]/20 px-3 pb-3 pt-3 sm:px-4">
            <div className="mx-auto max-w-3xl space-y-2.5">
              {videos.length > 1 && (
                <ul aria-label="Choose a video" className="flex flex-wrap gap-2">
                  {videos.map((video) => (
                    <li key={video.id}>
                      <button type="button" aria-pressed={activeVideo.id === video.id} onClick={() => setSelected(video.id)}
                        className={`rounded-md border px-2.5 py-1.5 text-left text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B7430] ${activeVideo.id === video.id
                          ? "border-[#C6A96A] bg-[#C6A96A]/15 text-[#0F1B2D]"
                          : "border-gray-200 text-gray-600 hover:bg-[#F6F8FB]"}`}>
                        {video.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="overflow-hidden rounded-lg">
                {/* Unmount the player on collapse so native and embedded videos stop. */}
                <TutorialVideoPlayer key={activeVideo.id} video={activeVideo} />
              </div>
              <div className="space-y-1 text-xs text-gray-600">
                <h3 className="text-sm font-semibold text-[#0F1B2D]">
                  {activeVideo.title}
                  {activeVideo.durationMinutes > 0 && <span className="ml-2 text-xs font-normal text-gray-600">{activeVideo.durationMinutes} min</span>}
                </h3>
                {activeVideo.description && <p>{activeVideo.description}</p>}
                {activeVideo.chapters.length > 0 && (
                  <details>
                    <summary className="cursor-pointer font-medium text-[#0F1B2D]">Video chapters</summary>
                    <ol className="mt-1 list-decimal space-y-1 pl-5">
                      {activeVideo.chapters.map((chapter, index) => <li key={index}>{chapter}</li>)}
                    </ol>
                  </details>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** Renders admin-selected videos on the page where the admin placed them. */
export default function TutorialPlacement({
  placement,
  className = "",
  title,
  max = 2,
}: TutorialPlacementProps) {
  const { data: session } = useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const videos = useTutorialVideos(role);
  const [active, setActive] = useState<TutorialVideo | null>(null);

  const visible = useMemo(
    () =>
      videos
        .filter((video) => video.placements.includes(placement))
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .slice(0, max),
    [max, placement, videos]
  );

  if (visible.length === 0) return null;
  const heading = title ?? `Watch: ${PLACEMENT_LABELS[placement]}`;
  if (placement === "DASHBOARD") {
    return <DashboardTutorials videos={visible} heading={heading} className={className} />;
  }

  return (
    <section className={`rounded-xl border border-[#C6A96A]/30 bg-white p-4 shadow-sm sm:p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0F1B2D]">
          <PlayCircle className="h-4 w-4 text-[#C6A96A]" />
          {heading}
        </h2>
        <Link href="/portal/tutorials" className="text-xs font-semibold text-[#C6A96A] hover:underline">
          All tutorials →
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {visible.map((video) => (
          <TutorialVideoCard key={video.id} video={video} compact onClick={() => setActive(video)} />
        ))}
      </div>
      <TutorialPlayerModal video={active} onClose={() => setActive(null)} />
    </section>
  );
}
