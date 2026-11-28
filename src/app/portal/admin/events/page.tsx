"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Globe, ImagePlus, Loader2, MapPin, Pencil, Trash2, X } from "lucide-react";

import { Button } from "@/components/portal/Button";
import { Card } from "@/components/portal/Card";
import { Table, TableActions, TableCell, TableRow } from "@/components/portal/Table";
import type { GlobalEventItem } from "@/lib/globalEvents";

type FormState = {
  title: string;
  description: string;
  location: string;
  country: string;
  startsAt: string;
  endsAt: string;
  linkUrl: string;
  sortOrder: string;
  isPublished: boolean;
};

const EMPTY_FORM: FormState = {
  title: "",
  description: "",
  location: "",
  country: "",
  startsAt: "",
  endsAt: "",
  linkUrl: "",
  sortOrder: "0",
  isPublished: true,
};

function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toForm(event: GlobalEventItem): FormState {
  return {
    title: event.title,
    description: event.description,
    location: event.location,
    country: event.country,
    startsAt: toLocalInput(event.startsAt),
    endsAt: toLocalInput(event.endsAt),
    linkUrl: event.linkUrl ?? "",
    sortOrder: String(event.sortOrder),
    isPublished: event.isPublished,
  };
}

function formatWhen(event: GlobalEventItem) {
  if (!event.startsAt) return "Date to be announced";
  const start = new Date(event.startsAt);
  const startLabel = start.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  if (!event.endsAt) return startLabel;
  const end = new Date(event.endsAt);
  if (end.toDateString() === start.toDateString()) return startLabel;
  return `${startLabel} – ${end.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;
}

export default function AdminEventsPage() {
  const [events, setEvents] = useState<GlobalEventItem[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [existingImage, setExistingImage] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/events", { cache: "no-store" });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json?.error || "Could not load events");
    setEvents(Array.isArray(json.items) ? json.items : []);
  }, []);

  useEffect(() => {
    load()
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load events"))
      .finally(() => setIsLoading(false));
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return events;
    return events.filter(
      (event) =>
        event.title.toLowerCase().includes(term) ||
        event.description.toLowerCase().includes(term) ||
        event.location.toLowerCase().includes(term) ||
        event.country.toLowerCase().includes(term)
    );
  }, [events, search]);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const resetForm = () => {
    setEditingId(null);
    setExistingImage(null);
    setForm(EMPTY_FORM);
    if (fileRef.current) fileRef.current.value = "";
  };

  const startEdit = (event: GlobalEventItem) => {
    setEditingId(event.id);
    setExistingImage(event.imageUrl);
    setForm(toForm(event));
    if (fileRef.current) fileRef.current.value = "";
    setError(null);
  };

  const save = async (submitEvent: React.FormEvent) => {
    submitEvent.preventDefault();
    setIsSaving(true);
    setError(null);

    const formData = new FormData();
    formData.append("title", form.title);
    formData.append("description", form.description);
    formData.append("location", form.location);
    formData.append("country", form.country);
    formData.append("startsAt", form.startsAt);
    formData.append("endsAt", form.endsAt);
    formData.append("linkUrl", form.linkUrl);
    formData.append("sortOrder", form.sortOrder);
    formData.append("isPublished", String(form.isPublished));
    const file = fileRef.current?.files?.[0];
    if (file) formData.append("file", file);

    try {
      const url = editingId ? `/api/admin/events/${editingId}` : "/api/admin/events";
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

  const togglePublished = async (event: GlobalEventItem) => {
    setBusyId(event.id);
    setError(null);
    try {
      const response = await fetch(`/api/admin/events/${event.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isPublished: !event.isPublished }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(json?.error || "Update failed");
      setEvents((prev) => prev.map((item) => (item.id === event.id ? json.item : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (event: GlobalEventItem) => {
    if (!window.confirm(`Delete "${event.title}"? This cannot be undone.`)) return;
    setBusyId(event.id);
    setError(null);
    try {
      const response = await fetch(`/api/admin/events/${event.id}`, { method: "DELETE" });
      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(json?.error || "Delete failed");
      }
      setEvents((prev) => prev.filter((item) => item.id !== event.id));
      if (editingId === event.id) resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">Global Events</h1>
        <p className="mt-1 text-sm text-gray-500">
          Create and manage events shown on the public events page — add all details and upload a cover picture.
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
            <Globe className="h-5 w-5 text-[#C6A96A]" />
            {editingId ? "Edit event" : "Add an event"}
          </h2>
          {editingId ? (
            <Button variant="ghost" size="sm" onClick={resetForm} type="button">
              <X className="mr-1 h-4 w-4" /> Cancel
            </Button>
          ) : null}
        </div>

        <form onSubmit={save} className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-gray-700 md:col-span-2">
            Event title
            <input
              required
              minLength={3}
              maxLength={160}
              value={form.title}
              onChange={(event) => updateField("title", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="GGBA Global Education Expo 2027"
            />
          </label>

          <label className="text-sm font-medium text-gray-700 md:col-span-2">
            Description & details
            <textarea
              rows={4}
              maxLength={4000}
              value={form.description}
              onChange={(event) => updateField("description", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="What the event is about, who it is for, agenda, registration instructions…"
            />
          </label>

          <label className="text-sm font-medium text-gray-700">
            Venue / location
            <input
              maxLength={200}
              value={form.location}
              onChange={(event) => updateField("location", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="Expo Georgia, Tbilisi"
            />
          </label>

          <label className="text-sm font-medium text-gray-700">
            Country
            <input
              maxLength={100}
              value={form.country}
              onChange={(event) => updateField("country", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="Georgia"
            />
          </label>

          <label className="text-sm font-medium text-gray-700">
            Starts
            <input
              type="datetime-local"
              value={form.startsAt}
              onChange={(event) => updateField("startsAt", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
            />
          </label>

          <label className="text-sm font-medium text-gray-700">
            Ends (optional)
            <input
              type="datetime-local"
              value={form.endsAt}
              onChange={(event) => updateField("endsAt", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
            />
          </label>

          <label className="text-sm font-medium text-gray-700 md:col-span-2">
            External link (optional)
            <input
              value={form.linkUrl}
              onChange={(event) => updateField("linkUrl", event.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="https://example.com/register"
            />
          </label>

          <div className="md:col-span-2">
            <span className="text-sm font-medium text-gray-700">Cover picture</span>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
              {existingImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={existingImage}
                  alt="Current event cover"
                  className="h-20 w-32 rounded-lg border border-gray-200 object-cover"
                />
              ) : (
                <div className="flex h-20 w-32 items-center justify-center rounded-lg border border-dashed border-gray-300 text-gray-400">
                  <ImagePlus className="h-6 w-6" />
                </div>
              )}
              <div className="flex-1">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif,.jpg,.jpeg,.png,.webp,.gif,.avif"
                  className="w-full rounded-lg border border-gray-300 bg-white text-sm file:mr-3 file:rounded-md file:border-0 file:bg-[#0F1B2D] file:px-3 file:py-2 file:text-white"
                />
                <p className="mt-1 text-xs text-gray-500">
                  JPG, PNG, WebP, GIF or AVIF — max 10 MB.
                  {editingId && existingImage ? " Leave empty to keep the current picture." : ""}
                </p>
              </div>
            </div>
          </div>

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

          <label className="flex items-center gap-2 self-end text-sm font-medium text-gray-700">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(event) => updateField("isPublished", event.target.checked)}
              className="rounded border-gray-300 text-[#C6A96A] focus:ring-[#C6A96A]"
            />
            Published on the public events page
          </label>

          <div className="md:col-span-2">
            <Button type="submit" isLoading={isSaving} disabled={isSaving}>
              {editingId ? "Save changes" : "Add event"}
            </Button>
          </div>
        </form>
      </Card>

      <Card noPadding>
        <div className="flex flex-col gap-3 border-b border-gray-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-[#0F1B2D]">
            Events <span className="text-sm font-normal text-gray-400">({events.length})</span>
          </h2>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search events"
            className="w-full rounded-lg border-gray-300 text-sm focus:border-[#C6A96A] focus:ring-[#C6A96A] sm:w-56"
          />
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center px-6 py-12 text-sm text-gray-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading events…
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-gray-500">
            No events yet. Add the first one above.
          </div>
        ) : (
          <Table
            columns={[
              { label: "Event", width: "38%" },
              { label: "When", width: "18%" },
              { label: "Where", width: "18%" },
              { label: "Status", width: "12%" },
              { label: "Actions", width: "14%" },
            ]}
            minWidth="860px"
          >
            {filtered.map((event) => (
              <TableRow key={event.id}>
                <TableCell>
                  <div className="flex items-start gap-3">
                    {event.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={event.imageUrl}
                        alt=""
                        className="h-12 w-16 flex-shrink-0 rounded-md border border-gray-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-16 flex-shrink-0 items-center justify-center rounded-md border border-dashed border-gray-300 text-gray-400">
                        <ImagePlus className="h-4 w-4" />
                      </div>
                    )}
                    <div>
                      <p className="font-medium text-[#0F1B2D]">{event.title}</p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-gray-500">
                        {event.description || "No description"}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5 text-[#C6A96A]" />
                    {formatWhen(event)}
                  </span>
                </TableCell>
                <TableCell className="text-xs text-gray-500">
                  {event.location || event.country ? (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#C6A96A]" />
                      {[event.location, event.country].filter(Boolean).join(", ")}
                    </span>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell>
                  <span
                    className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                      event.isPublished ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {event.isPublished ? "Published" : "Hidden"}
                  </span>
                </TableCell>
                <TableCell>
                  <TableActions>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === event.id}
                      onClick={() => startEdit(event)}
                    >
                      <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === event.id}
                      onClick={() => togglePublished(event)}
                    >
                      {event.isPublished ? "Unpublish" : "Publish"}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busyId === event.id}
                      onClick={() => remove(event)}
                      aria-label={`Delete ${event.title}`}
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
