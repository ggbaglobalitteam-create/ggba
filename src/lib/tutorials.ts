export type TutorialRole = "ALL" | "APPLICANT" | "AGENT" | "ADMIN";

export type Tutorial = {
  id: string;
  title: string;
  description: string;
  /** Which portal roles should see this tutorial. */
  roles: TutorialRole[];
  durationMinutes: number;
  /**
   * Unlisted YouTube video id. Product supplies the recordings; until an id is
   * filled in the card renders as "coming soon" instead of a broken player.
   */
  youtubeId: string;
  chapters: string[];
};

export const TUTORIALS: Tutorial[] = [
  {
    id: "create-account",
    title: "Create your GGBA Global account",
    description:
      "Register as an applicant or a partner agency, verify your email and sign in to the portal for the first time.",
    roles: ["ALL"],
    durationMinutes: 3,
    youtubeId: "",
    chapters: ["Choose applicant or agent", "Verify your email", "First sign-in"],
  },
  {
    id: "start-application",
    title: "Start a visa application",
    description:
      "Pick a destination and purpose, then complete the dynamic application form step by step.",
    roles: ["APPLICANT", "AGENT"],
    durationMinutes: 5,
    youtubeId: "",
    chapters: ["Choose a gateway", "Complete each step", "Save and submit"],
  },
  {
    id: "upload-documents",
    title: "Upload documents correctly",
    description:
      "File types, size limits, replacing a rejected document and understanding document statuses.",
    roles: ["ALL"],
    durationMinutes: 4,
    youtubeId: "",
    chapters: ["Accepted formats", "Uploading", "Replacing a rejected file"],
  },
  {
    id: "track-status",
    title: "Track your application status",
    description:
      "Where to see the current stage, what each status means and how to respond to information requests.",
    roles: ["APPLICANT"],
    durationMinutes: 3,
    youtubeId: "",
    chapters: ["Status timeline", "Information requests", "Messages"],
  },
  {
    id: "manage-applicants",
    title: "Manage applicants as a partner agency",
    description:
      "Create cases for your applicants, keep documents moving and see which cases are waiting on you.",
    roles: ["AGENT"],
    durationMinutes: 6,
    youtubeId: "",
    chapters: ["Adding an applicant", "Pending work", "Certificates"],
  },
  {
    id: "review-applications",
    title: "Review applications as an admin",
    description:
      "Work the review queue, request more information and update an application's status safely.",
    roles: ["ADMIN"],
    durationMinutes: 5,
    youtubeId: "",
    chapters: ["Review queue", "Requesting information", "Status changes"],
  },
];

export function tutorialsForRole(role: string | null | undefined): Tutorial[] {
  const normalized = String(role ?? "").toUpperCase();
  return TUTORIALS.filter(
    (tutorial) => tutorial.roles.includes("ALL") || tutorial.roles.includes(normalized as TutorialRole)
  );
}
