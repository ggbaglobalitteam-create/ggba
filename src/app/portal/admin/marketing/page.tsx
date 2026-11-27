"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileText, Loader2, Megaphone, Search, Trash2, UploadCloud } from "lucide-react";

import { Card } from "@/components/portal/Card";
import { Button } from "@/components/portal/Button";
import { Table, TableActions, TableCell, TableRow } from "@/components/portal/Table";

const CATEGORIES = ["BROCHURE", "FLYER", "SOCIAL", "PRESENTATION", "OTHER"] as const;

type MarketingAsset = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  country: string | null;
  fileUrl: string;
  fileType: string;
  sizeBytes: number | null;
  isPublished: boolean;
  createdAt: string;
};

function formatSize(bytes: number | null) {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function AdminMarketingPage() {
  const [assets, setAssets] = useState<MarketingAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [isUploading, setIsUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/marketing");
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || "Could not load marketing assets");
    setAssets(Array.isArray(json.items) ? json.items : []);
  }, []);

  useEffect(() => {
    load()
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load assets"))
      .finally(() => setIsLoading(false));
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return assets.filter((asset) => {
      const matchesCategory = categoryFilter === "ALL" || asset.category === categoryFilter;
      const matchesSearch =
        !term ||
        asset.title.toLowerCase().includes(term) ||
        (asset.country ?? "").toLowerCase().includes(term) ||
        (asset.description ?? "").toLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
  }, [assets, categoryFilter, search]);

  const handleUpload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const form = event.currentTarget;
    const formData = new FormData(form);
    setIsUploading(true);
    try {
      const res = await fetch("/api/admin/marketing", { method: "POST", body: formData });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Upload failed");
      form.reset();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  const togglePublished = async (asset: MarketingAsset) => {
    setBusyId(asset.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/marketing/${asset.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isPublished: !asset.isPublished }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Update failed");
      setAssets((prev) => prev.map((item) => (item.id === asset.id ? json.asset : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (asset: MarketingAsset) => {
    if (!window.confirm(`Delete "${asset.title}"? Agents will no longer see it.`)) return;
    setBusyId(asset.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/marketing/${asset.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error || "Delete failed");
      }
      setAssets((prev) => prev.filter((item) => item.id !== asset.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1B2D]">Marketing vault</h1>
          <p className="mt-1 text-sm text-gray-500">
            Publish brochures, flyers and social assets for approved partner agencies.
          </p>
        </div>
        <span className="text-xs text-gray-400">{assets.length} asset(s)</span>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <Card>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-[#0F1B2D]">
          <UploadCloud className="h-5 w-5 text-[#C6A96A]" /> Upload an asset
        </h2>
        <form ref={formRef} onSubmit={handleUpload} className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-gray-700">
            Title
            <input
              name="title"
              required
              minLength={2}
              maxLength={160}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="Georgia student visa brochure"
            />
          </label>
          <label className="text-sm font-medium text-gray-700">
            Category
            <select
              name="category"
              required
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              defaultValue="BROCHURE"
            >
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category.charAt(0) + category.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-gray-700">
            Country (optional)
            <input
              name="country"
              maxLength={80}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="Georgia"
            />
          </label>
          <label className="text-sm font-medium text-gray-700">
            File (PDF, image — max 25 MB)
            <input
              name="file"
              type="file"
              required
              accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.pptx,.docx"
              className="mt-1 w-full rounded-lg border border-gray-300 bg-white text-sm file:mr-3 file:rounded-md file:border-0 file:bg-[#0F1B2D] file:px-3 file:py-2 file:text-white"
            />
          </label>
          <label className="text-sm font-medium text-gray-700 md:col-span-2">
            Description (optional)
            <textarea
              name="description"
              maxLength={1000}
              rows={2}
              className="mt-1 w-full rounded-lg border-gray-300 focus:border-[#C6A96A] focus:ring-[#C6A96A]"
              placeholder="Short note on where agents should use this asset."
            />
          </label>
          <div className="md:col-span-2">
            <Button type="submit" isLoading={isUploading} disabled={isUploading}>
              {isUploading ? "Uploading…" : "Upload and publish"}
            </Button>
          </div>
        </form>
      </Card>

      <Card noPadding>
        <div className="flex flex-col gap-3 border-b border-gray-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-[#0F1B2D]">
            <Megaphone className="h-5 w-5 text-[#C6A96A]" /> Library
          </h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search assets"
                className="w-full rounded-lg border-gray-300 pl-9 text-sm focus:border-[#C6A96A] focus:ring-[#C6A96A] sm:w-56"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className="rounded-lg border-gray-300 text-sm focus:border-[#C6A96A] focus:ring-[#C6A96A]"
            >
              <option value="ALL">All categories</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category.charAt(0) + category.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center px-6 py-12 text-sm text-gray-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading assets…
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-gray-500">
            No assets yet. Upload the first brochure to open the vault for your agents.
          </div>
        ) : (
          <Table
            columns={[
              { label: "Asset", width: "34%" },
              { label: "Category", width: "12%" },
              { label: "Country", width: "12%" },
              { label: "Size", width: "10%" },
              { label: "Added", width: "12%" },
              { label: "Status", width: "10%" },
              { label: "Actions", width: "10%" },
            ]}
            minWidth="980px"
          >
            {filtered.map((asset) => (
              <TableRow key={asset.id}>
                <TableCell>
                  <div className="flex items-start gap-2">
                    <FileText className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#C6A96A]" />
                    <div>
                      <p className="font-medium text-[#0F1B2D]">{asset.title}</p>
                      {asset.description ? (
                        <p className="mt-0.5 text-xs text-gray-500">{asset.description}</p>
                      ) : null}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-xs uppercase tracking-wide text-gray-500">{asset.category}</TableCell>
                <TableCell>{asset.country || "—"}</TableCell>
                <TableCell>{formatSize(asset.sizeBytes)}</TableCell>
                <TableCell>{formatDate(asset.createdAt)}</TableCell>
                <TableCell>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                      asset.isPublished ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {asset.isPublished ? "Published" : "Hidden"}
                  </span>
                </TableCell>
                <TableCell>
                  <TableActions>
                    <a
                      href={asset.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-[#0F1B2D]"
                      title="Download"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void togglePublished(asset)}
                      disabled={busyId === asset.id}
                      className="rounded-md px-2 py-1 text-xs font-semibold text-[#0F1B2D] hover:bg-gray-100 disabled:opacity-50"
                    >
                      {asset.isPublished ? "Hide" : "Publish"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(asset)}
                      disabled={busyId === asset.id}
                      className="rounded-md p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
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
