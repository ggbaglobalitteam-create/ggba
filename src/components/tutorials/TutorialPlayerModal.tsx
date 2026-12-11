"use client";

import { Modal } from "@/components/portal/Modal";

import { Clock3 } from "lucide-react";

import type { TutorialVideo } from "@/lib/tutorialTypes";
import TutorialVideoPlayer from "./TutorialVideoPlayer";

interface TutorialPlayerModalProps {
  video: TutorialVideo | null;
  onClose: () => void;
}

export default function TutorialPlayerModal({ video, onClose }: TutorialPlayerModalProps) {
  if (!video) return null;

  return (
    <Modal isOpen onClose={onClose} title={video.title} size="lg"
      description={video.durationMinutes > 0 && (
        <span className="inline-flex items-center gap-1">
          <Clock3 aria-hidden="true" className="h-3.5 w-3.5" /> {video.durationMinutes} min
        </span>
      )}>
      <TutorialVideoPlayer video={video} autoPlay />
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
    </Modal>
  );
}
