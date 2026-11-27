"use client";

import React, { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { Clock3, ExternalLink, PlayCircle, Video } from "lucide-react";

import { PortalDashboardLayout } from "@/components/portal/PortalDashboardLayout";
import { Card } from "@/components/portal/Card";
import { navigationForRole } from "@/lib/portalNavigation";
import { tutorialsForRole, type Tutorial } from "@/lib/tutorials";

function thumbnail(tutorial: Tutorial) {
  return tutorial.youtubeId
    ? `https://i.ytimg.com/vi/${tutorial.youtubeId}/hqdefault.jpg`
    : null;
}

export default function TutorialsPage() {
  const { data: session } = useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const { navigation, roleTitle } = useMemo(() => navigationForRole(role), [role]);
  const tutorials = useMemo(() => tutorialsForRole(role), [role]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const active = tutorials.find((tutorial) => tutorial.id === activeId) ?? tutorials[0] ?? null;

  return (
    <PortalDashboardLayout navigation={navigation} roleTitle={roleTitle}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1B2D]">Tutorials</h1>
          <p className="mt-1 text-sm text-gray-500">
            Short walkthroughs of the portal. Each video is also available on YouTube if you
            prefer to watch it full screen.
          </p>
        </div>

        {active ? (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card noPadding className="bg-[#0F1B2D]">
                <div className="relative aspect-video w-full overflow-hidden rounded-t-xl bg-black">
                  {active.youtubeId ? (
                    <iframe
                      key={active.youtubeId}
                      src={`https://www.youtube-nocookie.com/embed/${active.youtubeId}?rel=0`}
                      title={active.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="absolute inset-0 h-full w-full"
                      loading="lazy"
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-gray-300">
                      <Video className="h-10 w-10 text-[#C6A96A]" />
                      <p className="text-sm font-semibold text-white">Recording coming soon</p>
                      <p className="max-w-sm text-xs text-gray-400">
                        The walkthrough for this topic is being produced. In the meantime, the
                        chapter list and the portal itself cover the same steps.
                      </p>
                    </div>
                  )}
                </div>
                <div className="p-6 text-white">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold">{active.title}</h2>
                    <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                      <Clock3 className="h-3.5 w-3.5" /> {active.durationMinutes} min
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-gray-300">{active.description}</p>
                  {active.youtubeId ? (
                    <a
                      href={`https://www.youtube.com/watch?v=${active.youtubeId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#C6A96A] hover:text-[#E0C88A]"
                    >
                      Open on YouTube <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : null}
                </div>
              </Card>
            </div>

            <Card>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                In this tutorial
              </h2>
              <ol className="mt-4 space-y-3">
                {active.chapters.map((chapter, index) => (
                  <li key={chapter} className="flex items-start gap-3 text-sm text-gray-700">
                    <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#F6F8FB] text-xs font-semibold text-[#0F1B2D]">
                      {index + 1}
                    </span>
                    {chapter}
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {tutorials.map((tutorial) => {
            const src = thumbnail(tutorial);
            const isActive = active?.id === tutorial.id;
            return (
              <button
                key={tutorial.id}
                type="button"
                onClick={() => setActiveId(tutorial.id)}
                className={`group overflow-hidden rounded-xl border bg-white text-left shadow-sm transition hover:shadow-md ${
                  isActive ? "border-[#C6A96A] ring-1 ring-[#C6A96A]" : "border-gray-100"
                }`}
              >
                <div className="relative aspect-video w-full bg-[#0F1B2D]">
                  {src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt="" className="h-full w-full object-cover opacity-80 transition group-hover:opacity-100" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <PlayCircle className="h-10 w-10 text-[#C6A96A]" />
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <h3 className="text-sm font-semibold text-[#0F1B2D]">{tutorial.title}</h3>
                  <p className="mt-1 line-clamp-2 text-xs text-gray-500">{tutorial.description}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">
                    <Clock3 className="h-3 w-3" /> {tutorial.durationMinutes} min
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </PortalDashboardLayout>
  );
}
