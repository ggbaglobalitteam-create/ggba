import seedEntries from "./tutorialsSeed.json";
import {
  type TutorialPlacement,
  type TutorialRole,
  type TutorialVideo,
} from "./tutorialTypes";

/** Bundled seed entries: shown when the tutorials API is unavailable. */
export type Tutorial = TutorialVideo;

export const TUTORIALS: TutorialVideo[] = seedEntries.map((entry) => ({
  id: entry.id,
  title: entry.title,
  description: entry.description,
  videoUrl: entry.videoUrl,
  youtubeId: entry.youtubeId || null,
  thumbnailUrl: entry.thumbnailUrl,
  roles: entry.roles as TutorialRole[],
  placements: entry.placements as TutorialPlacement[],
  chapters: entry.chapters,
  durationMinutes: entry.durationMinutes,
  sortOrder: entry.sortOrder,
  isPublished: entry.isPublished,
}));

export const TUTORIAL_SEED = TUTORIALS;

export function tutorialsForRole(
  role: string | null | undefined,
  videos: readonly TutorialVideo[] = TUTORIALS
): TutorialVideo[] {
  const normalized = String(role ?? "").toUpperCase();
  return videos.filter(
    (video) => video.roles.includes("ALL") || video.roles.includes(normalized as TutorialRole)
  );
}

export function tutorialsForPlacement(
  placement: TutorialPlacement,
  videos: readonly TutorialVideo[] = TUTORIALS
): TutorialVideo[] {
  return videos.filter((video) => video.placements.includes(placement));
}
