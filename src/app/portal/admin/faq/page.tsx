"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { HelpCircle, Loader2, Pencil, Search, Trash2, X } from "lucide-react";

import { Button } from "@/components/portal/Button";
import { Card } from "@/components/portal/Card";
import { Table, TableActions, TableCell, TableRow } from "@/components/portal/Table";
import { FAQ_AUDIENCES, type FaqAudience, type FaqEntry } from "@/lib/ai/faqTypes";

type FormState = {
  question: string;
  answer: string;
  keywords: string;
  links: string;
  audience: FaqAudience;
  category: string;
  sortOrder: string;
  isPublished: boolean;
};

const EMPTY_FORM: FormState = {
  question: "",
  answer: "",
  keywords: "",
  links: "",
  audience: "PUBLIC",
  category: "GENERAL",
  sortOrder: "0",
  isPublished: true,
};

function toForm(entry: FaqEntry): FormState {
  return {
    question: entry.question,
    answer: entry.answer,
    keywords: (entry.keywords ?? []).join(", "),
    links: (entry.links ?? [])
      .map((link) => `${link.label} | ${link.href}`)
      .join("\n"),
    audience: entry.audience ?? "PUBLIC",
    category: entry.category ?? "GENERAL",
    sortOrder: String(entry.sortOrder ?? 0),
    isPublished: entry.isPublished ?? true,
  };
}

function parseKeywords(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseLinks(value: string) {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separator = line.indexOf("|");
      const label = (separator === -1 ? line : line.slice(0, separator)).trim();
      const href = (separator === -1 ? line : line.slice(separator + 1)).trim();
      return { label, href };
    });
}

export default function AdminFaqPage() {
  const [items, setItems] = useState<FaqEntry[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [audienceFilter, setAudienceFilter] = useState("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/faq", { cache: "no-store" });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json?.error || "Could not load Q&A entries");
    setItems(Array.isArray(json.items) ? json.items : []);
  }, []);

  useEffect(() => {
    load()
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load Q&A"))
      .finally(() => setIsLoading(false));
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchesAudience = audienceFilter === "ALL" || (item.audience ?? "PUBLIC") === audienceFilter;
      const matchesSearch =
        !term ||
        item.question.toLowerCase().includes(term) ||
        item.answer.toLowerCase().includes(term) ||
        (item.category ?? "").toLowerCase().includes(term) ||
        (item.keywords ?? []).some((keyword) => keyword.toLowerCase().includes(term));
      return matchesAudience && matchesSearch;
    });
  }, [audienceFilter, items, search]);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const startEdit = (entry: FaqEntry) => {
    setEditingId(entry.id);
    setForm(toForm(entry));
    setError(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError(null);

    const payload = {
      question: form.question,
      answer: form.answer,
      keywords: parseKeywords(form.keywords),
      links: parseLinks(form.links),
      audience: form.audience,
      category: form.category,
      sortOrder: Number(form.sortOrder),
      isPublished: form.isPublished,
    };

    try {
      const url = editingId ? `/api/admin/faq/${editingId}` : "/api/admin/faq";
      const response = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(json?.error || "Save failed");

      await load();
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setIsSaving(false);
    }
  };

  const togglePublished = async (entry: FaqEntry) => {
    setBusyId(entry.id);
    setError(null);
    try {
      const response = await fetch(`/api/admin/faq/${entry.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isPublished: !entry.isPublished }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(json?.error || "Update failed");
      setItems((prev) => prev.map((item) => (item.id === entry.id ? json.item : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (entry: FaqEntry) => {
    if (!window.confirm(`Delete "${entry.question}"? This cannot be undone.`)) return;
    setBusyId(entry.id);
    setError(null);
    try {
      const response = await fetch(`/api/admin/faq/${entry.id}`, { method: "DELETE" });
      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(json?.error || "Delete failed");
      }
      setItems((prev) => prev.filter((item) => item.id !== entry.id));
      if (editingId === entry.id) resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">Assistant Q&amp;A</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage the pre-decided answers shown by the public and portal assistants. Changes appear
          on the next page load — no redeploy needed.
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-[#0F1B2D]">
            <HelpCircle className="h-5 w-5 text-[#C6A96A]" />
            {editingId ? "Edit answer" : "Add an answer"}
          </h2>
          {editingId ? (
            <Button variant="ghost" size="sm" onClick={resetForm} type="button">
              <X className="mr-1 h-4 w-4" /> Cancel
            </Button>
          ) : null}
        </div>

        <form onSubmit={save} className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-gray-700 md:col-span-2">
            Question
            <input
              required
              minLength={5}
              maxLength={200}
              value={form.question}
              onChange={(event) => updateField("question", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="How do I track my application?"
            />
          </label>

          <label className="text-sm font-medium text-gray-700 md:col-span-2">
            Answer
            <textarea
              required
              minLength={10}
              maxLength={3000}
              rows={4}
              value={form.answer}
              onChange={(event) => updateField("answer", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="Give a clear answer with the steps the user should take."
            />
          </label>

          <label className="text-sm font-medium text-gray-700">
            Audience
            <select
              value={form.audience}
              onChange={(event) => updateField("audience", event.target.value as FaqAudience)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
            >
              {FAQ_AUDIENCES.map((audience) => (
                <option key={audience} value={audience}>
                  {audience.charAt(0) + audience.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm font-medium text-gray-700">
            Category
            <input
              required
              maxLength={40}
              value={form.category}
              onChange={(event) => updateField("category", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="VISA, DOCUMENTS, PORTAL…"
            />
          </label>

          <label className="text-sm font-medium text-gray-700">
            Keywords (comma separated)
            <input
              value={form.keywords}
              onChange={(event) => updateField("keywords", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="visa, status, track"
            />
          </label>

          <label className="text-sm font-medium text-gray-700">
            Suggestion order (lower first)
            <input
              type="number"
              min={0}
              max={10000}
              value={form.sortOrder}
              onChange={(event) => updateField("sortOrder", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
            />
          </label>

          <label className="text-sm font-medium text-gray-700 md:col-span-2">
            Links (one per line: <code>Label | /path</code>, max 5)
            <textarea
              rows={3}
              value={form.links}
              onChange={(event) => updateField("links", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder={'Application status | /portal/applicant/status'}
            />
          </label>

          <label className="flex items-center gap-2 text-sm font-medium text-gray-700 md:col-span-2">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(event) => updateField("isPublished", event.target.checked)}
              className="rounded border-gray-300 text-[#C6A96A] focus:ring-[#C6A96A]"
            />
            Published (visible in the assistant)
          </label>

          <div className="md:col-span-2">
            <Button type="submit" isLoading={isSaving} disabled={isSaving}>
              {editingId ? "Save changes" : "Add answer"}
            </Button>
          </div>
        </form>
      </Card>

      <Card noPadding>
        <div className="flex flex-col gap-3 border-b border-gray-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-[#0F1B2D]">
            Entries <span className="text-sm font-normal text-gray-400">({items.length})</span>
          </h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search questions"
                className="w-full rounded-lg border-gray-300 pl-9 text-sm focus:border-[#C6A96A] focus:ring-[#C6A96A] sm:w-56"
              />
            </div>
            <select
              value={audienceFilter}
              onChange={(event) => setAudienceFilter(event.target.value)}
              className="rounded-lg border-gray-300 text-sm focus:border-[#C6A96A] focus:ring-[#C6A96A]"
            >
              <option value="ALL">All audiences</option>
              {FAQ_AUDIENCES.map((audience) => (
                <option key={audience} value={audience}>
                  {audience.charAt(0) + audience.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center px-6 py-12 text-sm text-gray-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading entries…
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-gray-500">
            No entries match this filter. Add one above or adjust the search.
          </div>
        ) : (
          <Table
            columns={[
              { label: "Question", width: "34%" },
              { label: "Audience", width: "10%" },
              { label: "Category", width: "12%" },
              { label: "Order", width: "8%" },
              { label: "Status", width: "12%" },
              { label: "Actions", width: "14%" },
            ]}
            minWidth="820px"
          >
            {filtered.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell>
                  <p className="font-medium text-[#0F1B2D]">{entry.question}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-gray-500">{entry.answer}</p>
                </TableCell>
                <TableCell className="text-xs uppercase tracking-wide text-gray-500">
                  {entry.audience ?? "PUBLIC"}
                </TableCell>
                <TableCell className="text-xs text-gray-500">{entry.category ?? "GENERAL"}</TableCell>
                <TableCell>{entry.sortOrder ?? 0}</TableCell>
                <TableCell>
                  <span
                    className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                      entry.isPublished
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {entry.isPublished ? "Published" : "Hidden"}
                  </span>
                </TableCell>
                <TableCell>
                  <TableActions>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === entry.id}
                      onClick={() => startEdit(entry)}
                    >
                      <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === entry.id}
                      onClick={() => togglePublished(entry)}
                    >
                      {entry.isPublished ? "Unpublish" : "Publish"}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busyId === entry.id}
                      onClick={() => remove(entry)}
                      aria-label={`Delete ${entry.question}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableActions>
                </TableCell>
              </TableRow>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
