/**
 * Deterministic FAQ knowledge base. The bundled seed JSON is the offline
 * fallback; the live widget loads admin-managed entries from `/api/faq` and
 * passes them to `matchFaq`. The matcher never invents an answer.
 */

import seedEntries from "./faqSeed.json";
import type { FaqAudience, FaqEntry, FaqLink, FaqMatch } from "./faqTypes";

export type { FaqAudience, FaqEntry, FaqLink, FaqMatch } from "./faqTypes";

export const FAQ_ENTRIES: FaqEntry[] = seedEntries.map((entry) => ({
  id: entry.id,
  question: entry.question,
  answer: entry.answer,
  keywords: entry.keywords,
  links: entry.links as FaqLink[],
  audience: entry.audience as FaqAudience,
  category: entry.category,
  sortOrder: entry.sortOrder,
}));

export const SUGGESTED_QUESTIONS = FAQ_ENTRIES.filter(
  (entry) => entry.audience === "PUBLIC"
)
  .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  .slice(0, 6)
  .map((entry) => entry.question);

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "can", "do", "does", "for", "from", "how", "i",
  "in", "is", "it", "me", "my", "of", "on", "or", "the", "to", "we", "what", "when", "where",
  "which", "who", "why", "will", "with", "you", "your", "am", "need", "should",
]);

// Very small synonym map so common phrasing reaches the right entry.
const SYNONYMS: Record<string, string> = {
  cost: "fee",
  costs: "fee",
  pricing: "fee",
  price: "fee",
  charges: "fee",
  payment: "pay",
  paid: "pay",
  application: "apply",
  applying: "apply",
  applied: "apply",
  uploads: "upload",
  uploading: "upload",
  documents: "document",
  docs: "document",
  forms: "form",
  visas: "visa",
  agencies: "agent",
  agency: "agent",
  partners: "partner",
  status: "track",
  tracking: "track",
};

function stem(token: string) {
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 4 && token.endsWith("es")) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith("s")) return token.slice(0, -1);
  return token;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token))
    .map((token) => {
      const stemmed = stem(token);
      return SYNONYMS[stemmed] ?? SYNONYMS[token] ?? stemmed;
    });
}

export function matchFaq(
  query: string,
  entries: readonly FaqEntry[] = FAQ_ENTRIES
): FaqMatch | null {
  const queryTokens = Array.from(new Set(tokenize(query)));
  if (!queryTokens.length) return null;

  const normalizedQuery = query.toLowerCase().trim();
  let best: FaqMatch | null = null;

  for (const entry of entries) {
    const entryTokens = new Set(tokenize(`${entry.question} ${entry.keywords.join(" ")}`));
    let score = 0;

    for (const token of queryTokens) {
      if (entryTokens.has(token)) score += 2;
      else if (token.length >= 4 && Array.from(entryTokens).some((candidate) => candidate.startsWith(token))) {
        score += 1;
      }
    }

    if (normalizedQuery.length > 5 && entry.question.toLowerCase().includes(normalizedQuery)) {
      score += 4;
    }

    if (score > (best?.score ?? 0)) best = { entry, score };
  }

  // Require a real overlap; a single weak hit is treated as "no answer".
  if (!best || best.score < 2) return null;
  return best;
}
