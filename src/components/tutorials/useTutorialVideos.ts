"use client";

import { useEffect, useState } from "react";

import { TUTORIAL_SEED, tutorialsForRole } from "@/lib/tutorials";
import type { TutorialVideo } from "@/lib/tutorialTypes";

/** Published, role-visible tutorials from the API, with a bundled fallback. */
export function useTutorialVideos(role?: string | null) {
  const [videos, setVideos] = useState<TutorialVideo[]>(() =>
    tutorialsForRole(role, TUTORIAL_SEED)
  );

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/tutorials", { signal: controller.signal, cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { items?: TutorialVideo[] } | null) => {
        if (data && Array.isArray(data.items)) setVideos(data.items);
      })
      .catch(() => {
        // Keep the bundled tutorials if the endpoint is unavailable.
      });

    return () => controller.abort();
  }, []);

  return videos;
}
