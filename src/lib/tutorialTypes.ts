export const TUTORIAL_ROLES = ["ALL", "APPLICANT", "AGENT", "ADMIN"] as const;
export type TutorialRole = (typeof TUTORIAL_ROLES)[number];

export const TUTORIAL_PLACEMENTS = [
  "TUTORIALS",
  "REGISTER",
  "DASHBOARD",
  "APPLICATION_FORM",
  "UPLOAD_DOCUMENTS",
  "PAYMENT",
  "BOOKING",
  "STATUS",
] as const;
export type TutorialPlacement = (typeof TUTORIAL_PLACEMENTS)[number];

export type TutorialVideo = {
  id: string;
  title: string;
  description: string;
  /** Public URL of an uploaded video file, or null for YouTube entries. */
  videoUrl: string | null;
  /** YouTube video id, or null for uploaded files. */
  youtubeId: string | null;
  thumbnailUrl: string | null;
  roles: TutorialRole[];
  placements: TutorialPlacement[];
  chapters: string[];
  durationMinutes: number;
  sortOrder: number;
  isPublished: boolean;
};

export const PLACEMENT_LABELS: Record<TutorialPlacement, string> = {
  TUTORIALS: "Tutorials library",
  REGISTER: "Registration page",
  DASHBOARD: "Role dashboards",
  APPLICATION_FORM: "Application form",
  UPLOAD_DOCUMENTS: "Document upload",
  PAYMENT: "Payment page",
  BOOKING: "Appointment booking",
  STATUS: "Application status",
};

export function tutorialThumbnail(video: Pick<TutorialVideo, "youtubeId" | "thumbnailUrl">) {
  if (video.thumbnailUrl) return video.thumbnailUrl;
  if (video.youtubeId) return `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`;
  return null;
}
