"use client";

import React from "react";
import { Clock3, PlayCircle } from "lucide-react";

import { tutorialThumbnail, type TutorialVideo } from "@/lib/tutorialTypes";

interface TutorialVideoCardProps {
  video: TutorialVideo;
  onClick: () => void;
  compact?: boolean;
  isActive?: boolean;
}

export default function TutorialVideoCard({
  video,
  onClick,
  compact = false,
  isActive = false,
}: TutorialVideoCardProps) {
  const thumbnail = tutorialThumbnail(video);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group overflow-hidden rounded-xl border bg-white text-left shadow-sm transition hover:shadow-md ${
        isActive ? "border-[#C6A96A] ring-1 ring-[#C6A96A]" : "border-gray-100"
      }`}
    >
      <div className="relative aspect-video w-full bg-[#0F1B2D]">
        {thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbnail}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover opacity-80 transition group-hover:opacity-100"
          />
        ) : null}
        <span className="absolute inset-0 flex items-center justify-center">
          <PlayCircle className="h-10 w-10 text-[#C6A96A] drop-shadow-lg" />
        </span>
      </div>
      <div className={compact ? "p-3" : "p-4"}>
        <h3 className="text-sm font-semibold text-[#0F1B2D]">{video.title}</h3>
        {video.description ? (
          <p className="mt-1 line-clamp-2 text-xs text-gray-500">{video.description}</p>
        ) : null}
        {video.durationMinutes > 0 ? (
          <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">
            <Clock3 className="h-3 w-3" /> {video.durationMinutes} min
          </span>
        ) : null}
      </div>
    </button>
  );
}
