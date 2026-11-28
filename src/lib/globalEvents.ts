import { z } from "zod";

export const MAX_EVENT_IMAGE_BYTES = 10 * 1024 * 1024;

const ALLOWED_IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif", "avif"];

export type GlobalEventItem = {
  id: string;
  title: string;
  description: string;
  location: string;
  country: string;
  startsAt: string | null;
  endsAt: string | null;
  imageUrl: string | null;
  linkUrl: string | null;
  isPublished: boolean;
  sortOrder: number;
};

export type GlobalEventRecord = {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  country: string | null;
  startsAt: Date | null;
  endsAt: Date | null;
  imageUrl: string | null;
  linkUrl: string | null;
  isPublished: boolean;
  sortOrder: number;
};

export function toGlobalEvent(row: GlobalEventRecord): GlobalEventItem {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    location: row.location ?? "",
    country: row.country ?? "",
    startsAt: row.startsAt ? row.startsAt.toISOString() : null,
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    imageUrl: row.imageUrl,
    linkUrl: row.linkUrl,
    isPublished: row.isPublished,
    sortOrder: row.sortOrder,
  };
}

/** Parses an ISO string or a `datetime-local` value; returns null for empty input. */
export function parseEventDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const dateField = z
  .string()
  .trim()
  .optional()
  .nullable()
  .refine((value) => !value || parseEventDate(value) !== null, {
    message: "Enter a valid date and time",
  });

const eventFields = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(4000).default(""),
  location: z.string().trim().max(200).default(""),
  country: z.string().trim().max(100).default(""),
  startsAt: dateField,
  endsAt: dateField,
  linkUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .refine((value) => !value || /^https?:\/\//i.test(value), {
      message: "Links must start with http:// or https://",
    }),
  sortOrder: z.number().int().min(0).max(10000).default(0),
  isPublished: z.boolean().default(true),
});

export const eventCreateSchema = eventFields.refine(
  (value) => {
    const start = parseEventDate(value.startsAt);
    const end = parseEventDate(value.endsAt);
    return !start || !end || end.getTime() >= start.getTime();
  },
  { message: "The end date cannot be before the start date", path: ["endsAt"] }
);

export const eventPatchSchema = eventFields
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "Nothing to update" })
  .refine(
    (value) => {
      const start = parseEventDate(value.startsAt);
      const end = parseEventDate(value.endsAt);
      return !start || !end || end.getTime() >= start.getTime();
    },
    { message: "The end date cannot be before the start date", path: ["endsAt"] }
  );

export function slugifyEventTitle(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "event"
  );
}

export function imageExtension(name: string) {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  return ALLOWED_IMAGE_EXTENSIONS.includes(extension) ? extension : "jpg";
}

export function eventImageError(file: File): string | null {
  if (file.size === 0) return "The image file is empty";
  if (file.size > MAX_EVENT_IMAGE_BYTES) return "Images must be 10 MB or smaller";
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_IMAGE_EXTENSIONS.includes(extension) && !file.type.startsWith("image/")) {
    return "Use a JPG, PNG, WebP, GIF or AVIF image";
  }
  return null;
}

/** Convert admin form fields into the same shape accepted by the Zod schemas. */
export function parseEventForm(form: FormData) {
  const data = {
    title: String(form.get("title") ?? ""),
    description: String(form.get("description") ?? ""),
    location: String(form.get("location") ?? ""),
    country: String(form.get("country") ?? ""),
    startsAt: String(form.get("startsAt") ?? "") || null,
    endsAt: String(form.get("endsAt") ?? "") || null,
    linkUrl: String(form.get("linkUrl") ?? "").trim() || null,
    sortOrder: Number(form.get("sortOrder") ?? 0),
    isPublished: String(form.get("isPublished") ?? "true") === "true",
  };

  const fileValue = form.get("file");
  return {
    data,
    file: fileValue instanceof File && fileValue.size > 0 ? fileValue : null,
  };
}
