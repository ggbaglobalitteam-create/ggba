export const FAQ_AUDIENCES = ["PUBLIC", "APPLICANT", "AGENT", "ADMIN"] as const;

export type FaqAudience = (typeof FAQ_AUDIENCES)[number];

export type FaqLink = { label: string; href: string };

export type FaqEntry = {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
  links?: FaqLink[];
  audience?: FaqAudience;
  category?: string;
  sortOrder?: number;
  isPublished?: boolean;
};

export type FaqMatch = { entry: FaqEntry; score: number };
