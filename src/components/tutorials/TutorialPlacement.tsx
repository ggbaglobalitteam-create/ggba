"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { PlayCircle } from "lucide-react";

import TutorialPlayerModal from "./TutorialPlayerModal";
import TutorialVideoCard from "./TutorialVideoCard";
import { useTutorialVideos } from "./useTutorialVideos";
import { PLACEMENT_LABELS, type TutorialPlacement, type TutorialVideo } from "@/lib/tutorialTypes";

interface TutorialPlacementProps {
  placement: TutorialPlacement;
  className?: string;
  title?: string;
  max?: number;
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

  return (
    <section className={`rounded-xl border border-[#C6A96A]/30 bg-white p-4 shadow-sm sm:p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0F1B2D]">
          <PlayCircle className="h-4 w-4 text-[#C6A96A]" />
          {title ?? `Watch: ${PLACEMENT_LABELS[placement]}`}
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
