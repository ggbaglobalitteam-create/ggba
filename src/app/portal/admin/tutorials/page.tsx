"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Pencil, PlayCircle, Search, Trash2, Video, X } from "lucide-react";

import { Button } from "@/components/portal/Button";
import { Card } from "@/components/portal/Card";
import { Table, TableActions, TableCell, TableRow } from "@/components/portal/Table";
import {
  PLACEMENT_LABELS,
  TUTORIAL_PLACEMENTS,
  TUTORIAL_ROLES,
  type TutorialPlacement,
  type TutorialRole,
  type TutorialVideo,
} from "@/lib/tutorialTypes";

type FormState = {
  title: string;
  description: string;
  source: "UPLOAD" | "YOUTUBE";
  youtubeUrl: string;
  roles: TutorialRole[];
  placements: TutorialPlacement[];
  chapters: string;
  durationMinutes: string;
  sortOrder: string;
  isPublished: boolean;
};

const EMPTY_FORM: FormState = {
  title: "",
  description: "",
  source: "UPLOAD",
  youtubeUrl: "",
  roles: ["ALL"],
  placements: ["TUTORIALS"],
  chapters: "",
  durationMinutes: "0",
  sortOrder: "0",
  isPublished: true,
};

function toForm(video: TutorialVideo): FormState {
  return {
    title: video.title,
    description: video.description,
    source: video.youtubeId ? "YOUTUBE" : "UPLOAD",
    youtubeUrl: video.youtubeId ? `https://www.youtube.com/watch?v=${video.youtubeId}` : "",
    roles: video.roles,
    placements: video.placements,
    chapters: video.chapters.join("\n"),
    durationMinutes: String(video.durationMinutes),
    sortOrder: String(video.sortOrder),
    isPublished: video.isPublished,
  };
}

export default function AdminTutorialsPage() {
  const [videos, setVideos] = useState<TutorialVideo[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [placementFilter, setPlacementFilter] = useState("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/tutorials", { cache: "no-store" });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json?.error || "Could not load tutorials");
    setVideos(Array.isArray(json.items) ? json.items : []);
  }, []);

  useEffect(() => {
    load()
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load tutorials"))
      .finally(() => setIsLoading(false));
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return videos.filter((video) => {
      const matchesPlacement =
        placementFilter === "ALL" || video.placements.includes(placementFilter as TutorialPlacement);
      const matchesSearch =
        !term ||
        video.title.toLowerCase().includes(term) ||
        video.description.toLowerCase().includes(term);
      return matchesPlacement && matchesSearch;
    });
  }, [placementFilter, search, videos]);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleInList = <T extends string>(key: "roles" | "placements", value: T) => {
    setForm((prev) => {
      const current = prev[key] as string[];
      const next = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value];
      return { ...prev, [key]: next } as FormState;
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    if (fileRef.current) fileRef.current.value = "";
  };

  const startEdit = (video: TutorialVideo) => {
    setEditingId(video.id);
    setForm(toForm(video));
    if (fileRef.current) fileRef.current.value = "";
    setError(null);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError(null);

    const formData = new FormData();
    formData.append("title", form.title);
    formData.append("description", form.description);
    formData.append("roles", form.roles.join(","));
    formData.append("placements", form.placements.join(","));
    formData.append("chapters", form.chapters);
    formData.append("durationMinutes", form.durationMinutes);
    formData.append("sortOrder", form.sortOrder);
    formData.append("isPublished", String(form.isPublished));
    if (form.source === "YOUTUBE") formData.append("youtubeUrl", form.youtubeUrl);
    else {
      const file = fileRef.current?.files?.[0];
      if (file) formData.append("file", file);
    }

    try {
      const url = editingId ? `/api/admin/tutorials/${editingId}` : "/api/admin/tutorials";
      const response = await fetch(url, { method: editingId ? "PATCH" : "POST", body: formData });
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

  const togglePublished = async (video: TutorialVideo) => {
    setBusyId(video.id);
    setError(null);
    try {
      const response = await fetch(`/api/admin/tutorials/${video.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isPublished: !video.isPublished }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(json?.error || "Update failed");
      setVideos((prev) => prev.map((item) => (item.id === video.id ? json.item : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (video: TutorialVideo) => {
    if (!window.confirm(`Delete "${video.title}"? This cannot be undone.`)) return;
    setBusyId(video.id);
    setError(null);
    try {
      const response = await fetch(`/api/admin/tutorials/${video.id}`, { method: "DELETE" });
      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(json?.error || "Delete failed");
      }
      setVideos((prev) => prev.filter((item) => item.id !== video.id));
      if (editingId === video.id) resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">Video tutorials</h1>
        <p className="mt-1 text-sm text-gray-500">
          Upload videos or link YouTube recordings, then choose the pages where each one appears.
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
            <Video className="h-5 w-5 text-[#C6A96A]" />
            {editingId ? "Edit tutorial" : "Add a tutorial"}
          </h2>
          {editingId ? (
            <Button variant="ghost" size="sm" onClick={resetForm} type="button">
              <X className="mr-1 h-4 w-4" /> Cancel
            </Button>
          ) : null}
        </div>

        <form onSubmit={save} className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-gray-700 md:col-span-2">
            Title
            <input
              required
              minLength={3}
              maxLength={160}
              value={form.title}
              onChange={(event) => updateField("title", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="How to register as an applicant"
            />
          </label>

          <label className="text-sm font-medium text-gray-700 md:col-span-2">
            Description
            <textarea
              maxLength={1000}
              rows={2}
              value={form.description}
              onChange={(event) => updateField("description", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
            />
          </label>

          <div className="md:col-span-2">
            <span className="text-sm font-medium text-gray-700">Video source</span>
            <div className="mt-2 flex gap-4 text-sm">
              {(["UPLOAD", "YOUTUBE"] as const).map((source) => (
                <label key={source} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="source"
                    checked={form.source === source}
                    onChange={() => updateField("source", source)}
                    className="border-gray-300 text-[#C6A96A] focus:ring-[#C6A96A]"
                  />
                  {source === "UPLOAD" ? "Upload a video file" : "YouTube URL"}
                </label>
              ))}
            </div>
          </div>

          {form.source === "UPLOAD" ? (
            <label className="text-sm font-medium text-gray-700 md:col-span-2">
              Video file {editingId ? "(leave empty to keep the current video)" : "(MP4, WebM — max 100 MB)"}
              <input
                ref={fileRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.webm,.mov,.m4v,.ogg"
                className="mt-1 w-full rounded-lg border border-gray-300 bg-white text-sm file:mr-3 file:rounded-md file:border-0 file:bg-[#0F1B2D] file:px-3 file:py-2 file:text-white"
              />
            </label>
          ) : (
            <label className="text-sm font-medium text-gray-700 md:col-span-2">
              YouTube URL
              <input
                required
                value={form.youtubeUrl}
                onChange={(event) => updateField("youtubeUrl", event.target.value)}
                className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
                placeholder="https://www.youtube.com/watch?v=..."
              />
            </label>
          )}

          <fieldset className="md:col-span-1">
            <legend className="text-sm font-medium text-gray-700">Audience</legend>
            <div className="mt-2 space-y-1.5">
              {TUTORIAL_ROLES.map((role) => (
                <label key={role} className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={form.roles.includes(role)}
                    onChange={() => toggleInList("roles", role)}
                    className="rounded border-gray-300 text-[#C6A96A] focus:ring-[#C6A96A]"
                  />
                  {role.charAt(0) + role.slice(1).toLowerCase()}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="md:col-span-1">
            <legend className="text-sm font-medium text-gray-700">Show on pages</legend>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {TUTORIAL_PLACEMENTS.map((placement) => (
                <label key={placement} className="flex items-center gap-2 text-xs text-gray-700">
                  <input
                    type="checkbox"
                    checked={form.placements.includes(placement)}
                    onChange={() => toggleInList("placements", placement)}
                    className="rounded border-gray-300 text-[#C6A96A] focus:ring-[#C6A96A]"
                  />
                  {PLACEMENT_LABELS[placement]}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="text-sm font-medium text-gray-700 md:col-span-2">
            Chapters (one per line)
            <textarea
              rows={3}
              value={form.chapters}
              onChange={(event) => updateField("chapters", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder={"Choose a gateway\nComplete each step\nSave and submit"}
            />
          </label>

          <label className="text-sm font-medium text-gray-700">
            Duration (minutes)
            <input
              type="number"
              min={0}
              max={240}
              value={form.durationMinutes}
              onChange={(event) => updateField("durationMinutes", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
            />
          </label>

          <label className="text-sm font-medium text-gray-700">
            Order (lower first)
            <input
              type="number"
              min={0}
              max={10000}
              value={form.sortOrder}
              onChange={(event) => updateField("sortOrder", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
            />
          </label>

          <label className="flex items-center gap-2 text-sm font-medium text-gray-700 md:col-span-2">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(event) => updateField("isPublished", event.target.checked)}
              className="rounded border-gray-300 text-[#C6A96A] focus:ring-[#C6A96A]"
            />
            Published
          </label>

          <div className="md:col-span-2">
            <Button type="submit" isLoading={isSaving} disabled={isSaving}>
              {editingId ? "Save changes" : "Add tutorial"}
            </Button>
          </div>
        </form>
      </Card>

      <Card noPadding>
        <div className="flex flex-col gap-3 border-b border-gray-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-[#0F1B2D]">
            Library <span className="text-sm font-normal text-gray-400">({videos.length})</span>
          </h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tutorials"
                className="w-full rounded-lg border-gray-300 pl-9 text-sm focus:border-[#C6A96A] focus:ring-[#C6A96A] sm:w-56"
              />
            </div>
            <select
              value={placementFilter}
              onChange={(event) => setPlacementFilter(event.target.value)}
              className="rounded-lg border-gray-300 text-sm focus:border-[#C6A96A] focus:ring-[#C6A96A]"
            >
              <option value="ALL">All placements</option>
              {TUTORIAL_PLACEMENTS.map((placement) => (
                <option key={placement} value={placement}>
                  {PLACEMENT_LABELS[placement]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center px-6 py-12 text-sm text-gray-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading tutorials…
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-gray-500">
            No tutorials match this filter. Add one above or adjust the search.
          </div>
        ) : (
          <Table
            columns={[
              { label: "Tutorial", width: "30%" },
              { label: "Source", width: "12%" },
              { label: "Audience", width: "14%" },
              { label: "Placements", width: "20%" },
              { label: "Status", width: "10%" },
              { label: "Actions", width: "14%" },
            ]}
            minWidth="900px"
          >
            {filtered.map((video) => (
              <TableRow key={video.id}>
                <TableCell>
                  <div className="flex items-start gap-2">
                    <PlayCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#C6A96A]" />
                    <div>
                      <p className="font-medium text-[#0F1B2D]">{video.title}</p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-gray-500">{video.description}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-xs uppercase tracking-wide text-gray-500">
                  {video.youtubeId ? "YouTube" : video.videoUrl ? "Upload" : "No video yet"}
                </TableCell>
                <TableCell className="text-xs text-gray-500">{video.roles.join(", ")}</TableCell>
                <TableCell className="text-xs text-gray-500">
                  {video.placements.slice(0, 2).map((p) => PLACEMENT_LABELS[p]).join(", ")}
                  {video.placements.length > 2 ? ` +${video.placements.length - 2}` : ""}
                </TableCell>
                <TableCell>
                  <span
                    className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                      video.isPublished
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {video.isPublished ? "Published" : "Hidden"}
                  </span>
                </TableCell>
                <TableCell>
                  <TableActions>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === video.id}
                      onClick={() => startEdit(video)}
                    >
                      <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === video.id}
                      onClick={() => togglePublished(video)}
                    >
                      {video.isPublished ? "Unpublish" : "Publish"}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busyId === video.id}
                      onClick={() => remove(video)}
                      aria-label={`Delete ${video.title}`}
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
