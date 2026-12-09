"use client";

import React, { useEffect, useRef } from "react";
import { PlayCircle } from "lucide-react";
import { tutorialThumbnail, type TutorialVideo } from "@/lib/tutorialTypes";

export default function TutorialVideoPlayer({ video, autoPlay = false }: { video: TutorialVideo; autoPlay?: boolean }) {
  const media = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const player = media.current;
    return () => player?.pause();
  }, [video.videoUrl]);
  const youtubeId = video.youtubeId && /^[A-Za-z0-9_-]{11}$/.test(video.youtubeId) ? video.youtubeId : null;

  return (
    <div className="relative aspect-video w-full overflow-hidden bg-black">
      {youtubeId ? (
        <iframe
          key={youtubeId}
          src={`https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0${autoPlay ? "&autoplay=1" : ""}`}
          title={video.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
        />
      ) : video.videoUrl ? (
        <video
          key={video.videoUrl}
          ref={media}
          aria-label={video.title}
          src={video.videoUrl}
          controls
          autoPlay={autoPlay}
          playsInline
          poster={tutorialThumbnail(video) ?? undefined}
          className="absolute inset-0 h-full w-full"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-gray-300">
          <PlayCircle aria-hidden="true" className="h-10 w-10 text-[#C6A96A] sm:h-12 sm:w-12" />
          <p className="text-sm font-semibold text-white">Recording coming soon</p>
          <p className="max-w-sm text-xs text-gray-400">The written steps cover the same process.</p>
        </div>
      )}
    </div>
  );
}
