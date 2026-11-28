export const MAX_TUTORIAL_FILE_BYTES = 100 * 1024 * 1024;

const ALLOWED_EXTENSIONS = ["mp4", "webm", "mov", "m4v", "ogg"];

export function splitCommaList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "tutorial"
  );
}

export function videoFileError(file: File): string | null {
  if (file.size === 0) return "The video file is empty";
  if (file.size > MAX_TUTORIAL_FILE_BYTES) return "Videos must be 100 MB or smaller";
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.includes(extension) && !file.type.startsWith("video/")) {
    return "Use an MP4, WebM, MOV, M4V or OGG video file";
  }
  return null;
}

export function videoExtension(name: string) {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  return ALLOWED_EXTENSIONS.includes(extension) ? extension : "mp4";
}

/** Convert admin form fields into the same shape accepted by the Zod schemas. */
export function parseTutorialForm(form: FormData) {
  const fileValue = form.get("file");
  const youtubeUrl = String(form.get("youtubeUrl") ?? "").trim();

  const data = {
    title: String(form.get("title") ?? ""),
    description: String(form.get("description") ?? ""),
    roles: splitCommaList(String(form.get("roles") ?? "")),
    placements: splitCommaList(String(form.get("placements") ?? "")),
    chapters: String(form.get("chapters") ?? "")
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean),
    durationMinutes: Number(form.get("durationMinutes") ?? 0),
    sortOrder: Number(form.get("sortOrder") ?? 0),
    isPublished: String(form.get("isPublished") ?? "true") === "true",
    youtubeUrl: youtubeUrl || undefined,
  };

  return { data, file: fileValue instanceof File && fileValue.size > 0 ? fileValue : null, youtubeUrl };
}
