import { z } from "zod";

import { FAQ_AUDIENCES, type FaqAudience, type FaqEntry, type FaqLink } from "./faqTypes";

/** Only relative paths and http(s) URLs may be rendered as answer chips. */
export function isSafeHref(href: string): boolean {
  const value = href.trim();
  if (!value) return false;
  if (value.startsWith("/")) {
    // Browsers treat backslashes in paths like protocol-relative URLs.
    return !value.startsWith("//") && !value.includes("\\");
  }
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const linkSchema = z.object({
  label: z.string().trim().min(1).max(80),
  href: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine(isSafeHref, "Links must be relative paths or http(s) URLs"),
});

export const faqCreateSchema = z.object({
  question: z.string().trim().min(5).max(200),
  answer: z.string().trim().min(10).max(3000),
  keywords: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  links: z.array(linkSchema).max(5).default([]),
  audience: z.enum(FAQ_AUDIENCES).default("PUBLIC"),
  category: z.string().trim().min(1).max(40).default("GENERAL"),
  isPublished: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10000).default(0),
});

export const faqPatchSchema = faqCreateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "Nothing to update" }
);

export type FaqInput = z.infer<typeof faqCreateSchema>;

export type FaqItemRecord = {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
  links: unknown;
  audience: string;
  category: string;
  isPublished: boolean;
  sortOrder: number;
};

/** Defensively normalise a stored Json value before it reaches the browser. */
export function parseLinks(value: unknown): FaqLink[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .filter(
      (item) =>
        typeof item.label === "string" &&
        typeof item.href === "string" &&
        isSafeHref(item.href)
    )
    .slice(0, 5)
    .map((item) => ({
      label: (item.label as string).trim().slice(0, 80),
      href: (item.href as string).trim(),
    }));
}

export function toFaqEntry(row: FaqItemRecord): FaqEntry {
  return {
    id: row.id,
    question: row.question,
    answer: row.answer,
    keywords: Array.isArray(row.keywords) ? row.keywords.filter((key) => typeof key === "string") : [],
    links: parseLinks(row.links),
    audience: FAQ_AUDIENCES.includes(row.audience as FaqAudience)
      ? (row.audience as FaqAudience)
      : "PUBLIC",
    category: row.category,
    sortOrder: row.sortOrder,
    isPublished: row.isPublished,
  };
}
