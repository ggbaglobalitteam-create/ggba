import { z } from "zod";

import {
  TUTORIAL_PLACEMENTS,
  TUTORIAL_ROLES,
  type TutorialPlacement,
  type TutorialRole,
  type TutorialVideo,
} from "./tutorialTypes";

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** Accepts watch, youtu.be, embed, shorts URLs or a bare 11-character id. */
export function parseYouTubeId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  if (YOUTUBE_ID.test(value)) return value;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  const protocol = url.protocol.toLowerCase();
  if (protocol !== "http:" && protocol !== "https:") return null;

  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0] ?? "";
    return YOUTUBE_ID.test(id) ? id : null;
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    const queryId = url.searchParams.get("v") ?? "";
    if (YOUTUBE_ID.test(queryId)) return queryId;
    const pathMatch = url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
    return pathMatch ? pathMatch[1] : null;
  }
  return null;
}

export function youtubeThumbnail(youtubeId: string) {
  return `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
}

const tutorialFields = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(1000).default(""),
  roles: z.array(z.enum(TUTORIAL_ROLES)).min(1).default(["ALL"]),
  placements: z.array(z.enum(TUTORIAL_PLACEMENTS)).min(1).default(["TUTORIALS"]),
  chapters: z.array(z.string().trim().min(1).max(160)).max(12).default([]),
  durationMinutes: z.number().int().min(0).max(240).default(0),
  sortOrder: z.number().int().min(0).max(10000).default(0),
  isPublished: z.boolean().default(true),
  youtubeUrl: z.string().trim().max(500).optional().nullable(),
});

export const tutorialCreateSchema = tutorialFields.refine(
  (value) => !value.youtubeUrl || Boolean(parseYouTubeId(value.youtubeUrl)),
  { message: "Enter a valid YouTube URL", path: ["youtubeUrl"] }
);

export const tutorialPatchSchema = tutorialFields
  .partial()
  .extend({ youtubeUrl: z.string().trim().max(500).optional().nullable() })
  .refine((value) => Object.keys(value).length > 0, { message: "Nothing to update" });

export type TutorialInput = z.infer<typeof tutorialFields>;

export type TutorialVideoRecord = {
  id: string;
  title: string;
  description: string | null;
  videoUrl: string | null;
  youtubeId: string | null;
  thumbnailUrl: string | null;
  roles: string[];
  placements: string[];
  chapters: string[];
  durationMinutes: number;
  sortOrder: number;
  isPublished: boolean;
};

function normalizeList<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(value)) return [];
  return allowed.filter((item) => value.includes(item));
}

export function toTutorialVideo(row: TutorialVideoRecord): TutorialVideo {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    videoUrl: row.videoUrl,
    youtubeId: row.youtubeId,
    thumbnailUrl: row.thumbnailUrl,
    roles: normalizeList<TutorialRole>(row.roles, TUTORIAL_ROLES),
    placements: normalizeList<TutorialPlacement>(row.placements, TUTORIAL_PLACEMENTS),
    chapters: Array.isArray(row.chapters) ? row.chapters.filter((item) => typeof item === "string") : [],
    durationMinutes: row.durationMinutes,
    sortOrder: row.sortOrder,
    isPublished: row.isPublished,
  };
}
