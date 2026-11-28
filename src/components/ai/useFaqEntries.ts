"use client";

import { useEffect, useState } from "react";

import { FAQ_ENTRIES, SUGGESTED_QUESTIONS } from "@/lib/ai/faqKnowledgeBase";
import type { FaqEntry } from "@/lib/ai/faqTypes";

/**
 * Loads admin-managed answers and falls back to the bundled seed entries if
 * the endpoint is unavailable. Callers can restrict results to PUBLIC so the
 * marketing-site widget never shows role-specific suggestions.
 */
export function useFaqEntries({ publicOnly = false }: { publicOnly?: boolean } = {}) {
  const [entries, setEntries] = useState<FaqEntry[]>(() =>
    publicOnly ? FAQ_ENTRIES.filter((entry) => entry.audience === "PUBLIC") : FAQ_ENTRIES
  );
  const [suggestions, setSuggestions] = useState<string[]>(() =>
    publicOnly
      ? SUGGESTED_QUESTIONS
      : [...FAQ_ENTRIES]
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          .slice(0, 4)
          .map((entry) => entry.question)
  );

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/faq", { signal: controller.signal, cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { items?: FaqEntry[] } | null) => {
        if (!data || !Array.isArray(data.items) || data.items.length === 0) return;
        const visible = publicOnly
          ? data.items.filter((entry) => (entry.audience ?? "PUBLIC") === "PUBLIC")
          : data.items;
        if (visible.length === 0) return;

        setEntries(visible);
        setSuggestions(
          [...visible]
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
            .slice(0, 4)
            .map((entry) => entry.question)
        );
      })
      .catch(() => {
        // Keep the bundled entries: the assistant still answers offline.
      });

    return () => controller.abort();
  }, [publicOnly]);

  return { entries, suggestions };
}
