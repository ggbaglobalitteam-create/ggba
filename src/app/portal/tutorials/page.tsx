"use client";

import React, { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { Clock3, PlayCircle } from "lucide-react";

import TutorialPlayerModal from "@/components/tutorials/TutorialPlayerModal";
import TutorialVideoCard from "@/components/tutorials/TutorialVideoCard";
import { useTutorialVideos } from "@/components/tutorials/useTutorialVideos";
import { PortalDashboardLayout } from "@/components/portal/PortalDashboardLayout";
import { Card } from "@/components/portal/Card";
import { navigationForRole } from "@/lib/portalNavigation";
import type { TutorialVideo } from "@/lib/tutorialTypes";

export default function TutorialsPage() {
  const { data: session } = useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const { navigation, roleTitle } = useMemo(() => navigationForRole(role), [role]);
  const videos = useTutorialVideos(role);
  const [active, setActive] = useState<TutorialVideo | null>(null);

  const tutorials = useMemo(
    () =>
      videos
        .filter((video) => video.placements.includes("TUTORIALS"))
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [videos]
  );

  const activeVideo = active && tutorials.some((video) => video.id === active.id) ? active : null;

  return (
    <PortalDashboardLayout navigation={navigation} roleTitle={roleTitle}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1B2D]">Tutorials</h1>
          <p className="mt-1 text-sm text-gray-500">
            Short walkthroughs of the portal. Select a video to watch it here, or use the player to
            open it full screen.
          </p>
        </div>

        {activeVideo ? (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card noPadding className="bg-[#0F1B2D]">
                <div className="relative aspect-video w-full overflow-hidden rounded-t-xl bg-black">
                  <button
                    type="button"
                    onClick={() => setActive(activeVideo)}
                    className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center text-white transition hover:bg-black/20"
                  >
                    <PlayCircle className="h-14 w-14 text-[#C6A96A]" />
                    <span className="text-sm font-semibold">Play {activeVideo.title}</span>
                  </button>
                </div>
                <div className="p-6 text-white">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold">{activeVideo.title}</h2>
                    {activeVideo.durationMinutes > 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                        <Clock3 className="h-3.5 w-3.5" /> {activeVideo.durationMinutes} min
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm text-gray-300">{activeVideo.description}</p>
                </div>
              </Card>
            </div>

            <Card>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                In this tutorial
              </h2>
              {activeVideo.chapters.length > 0 ? (
                <ol className="mt-4 space-y-3">
                  {activeVideo.chapters.map((chapter, index) => (
                    <li key={chapter} className="flex items-start gap-3 text-sm text-gray-700">
                      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#F6F8FB] text-xs font-semibold text-[#0F1B2D]">
                        {index + 1}
                      </span>
                      {chapter}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-4 text-sm text-gray-500">No chapter notes for this video.</p>
              )}
            </Card>
          </div>
        ) : null}

        {tutorials.length === 0 ? (
          <div className="rounded-xl border border-gray-100 bg-white px-6 py-12 text-center text-sm text-gray-500">
            No tutorial videos have been published yet.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {tutorials.map((video) => (
              <TutorialVideoCard
                key={video.id}
                video={video}
                isActive={activeVideo?.id === video.id}
                onClick={() => setActive(video)}
              />
            ))}
          </div>
        )}

        <TutorialPlayerModal video={activeVideo} onClose={() => setActive(null)} />
      </div>
    </PortalDashboardLayout>
  );
}
