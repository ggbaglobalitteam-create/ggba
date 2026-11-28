"use client";

import React, { useEffect } from "react";
import { Clock3, PlayCircle, X } from "lucide-react";

import { tutorialThumbnail, type TutorialVideo } from "@/lib/tutorialTypes";

interface TutorialPlayerModalProps {
  video: TutorialVideo | null;
  onClose: () => void;
}

export default function TutorialPlayerModal({ video, onClose }: TutorialPlayerModalProps) {
  useEffect(() => {
    if (!video) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [video, onClose]);

  if (!video) return null;

  const youtubeId =
    video.youtubeId && /^[A-Za-z0-9_-]{11}$/.test(video.youtubeId) ? video.youtubeId : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={video.title}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <div className="relative aspect-video w-full overflow-hidden bg-black">
          {youtubeId ? (
            <iframe
              key={youtubeId}
              src={`https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&autoplay=1`}
              title={video.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="absolute inset-0 h-full w-full"
            />
          ) : video.videoUrl ? (
            <video
              key={video.videoUrl}
              src={video.videoUrl}
              controls
              autoPlay
              playsInline
              poster={tutorialThumbnail(video) ?? undefined}
              className="absolute inset-0 h-full w-full"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-gray-300">
              <PlayCircle className="h-12 w-12 text-[#C6A96A]" />
              <p className="text-sm font-semibold text-white">Recording coming soon</p>
              <p className="max-w-sm text-xs text-gray-400">
                This walkthrough is being produced. The steps below cover the same process.
              </p>
            </div>
          )}
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-[#0F1B2D]">{video.title}</h2>
              {video.durationMinutes > 0 ? (
                <span className="mt-1 inline-flex items-center gap-1 text-xs text-gray-400">
                  <Clock3 className="h-3.5 w-3.5" /> {video.durationMinutes} min
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tutorial"
              className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {video.description ? <p className="mt-3 text-sm text-gray-600">{video.description}</p> : null}

          {video.chapters.length > 0 ? (
            <ol className="mt-4 grid gap-2 sm:grid-cols-2">
              {video.chapters.map((chapter, index) => (
                <li key={chapter} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-[#F6F8FB] text-[11px] font-semibold text-[#0F1B2D]">
                    {index + 1}
                  </span>
                  {chapter}
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </div>
    </div>
  );
}
