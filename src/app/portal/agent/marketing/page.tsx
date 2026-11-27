"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, FileText, Loader2, Search } from "lucide-react";

import { Card } from "@/components/portal/Card";

const CATEGORIES = ["ALL", "BROCHURE", "FLYER", "SOCIAL", "PRESENTATION", "OTHER"] as const;

type MarketingAsset = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  country: string | null;
  fileUrl: string;
  fileType: string;
  sizeBytes: number | null;
  createdAt: string;
};

function formatSize(bytes: number | null) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AgentMarketingPage() {
  const [assets, setAssets] = useState<MarketingAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("ALL");

  useEffect(() => {
    let active = true;
    fetch("/api/marketing")
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error || "Could not load marketing material");
        return json;
      })
      .then((json) => {
        if (active) setAssets(Array.isArray(json.items) ? json.items : []);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load marketing material");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return assets.filter((asset) => {
      const matchesCategory = category === "ALL" || asset.category === category;
      const matchesSearch =
        !term ||
        asset.title.toLowerCase().includes(term) ||
        (asset.description ?? "").toLowerCase().includes(term) ||
        (asset.country ?? "").toLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
  }, [assets, category, search]);

  const countries = useMemo(
    () => Array.from(new Set(assets.map((asset) => asset.country).filter(Boolean))).sort(),
    [assets]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">Marketing vault</h1>
        <p className="mt-1 text-sm text-gray-500">
          Brochures, flyers and social assets you can share with your applicants.
          {countries.length ? ` Available for ${countries.join(", ")}.` : ""}
        </p>
      </div>

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by title, country or topic"
              className="w-full rounded-lg border-gray-300 pl-9 text-sm focus:border-[#C6A96A] focus:ring-[#C6A96A]"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  category === item
                    ? "bg-[#0F1B2D] text-white"
                    : "bg-[#F6F8FB] text-gray-600 hover:bg-gray-200"
                }`}
              >
                {item === "ALL" ? "All" : item.charAt(0) + item.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {error ? (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      ) : isLoading ? (
        <div className="flex items-center justify-center py-16 text-sm text-gray-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading marketing material…
        </div>
      ) : filtered.length === 0 ? (
        <Card className="py-16 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="font-medium text-[#0F1B2D]">No assets available yet</p>
          <p className="mt-1 text-sm text-gray-500">
            {assets.length
              ? "Nothing matches this filter. Try another category or search term."
              : "Our team is preparing the first brochures — check back soon."}
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((asset) => (
            <Card key={asset.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className="rounded-full bg-[#F6F8FB] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                    {asset.category}
                  </span>
                  {asset.country ? (
                    <span className="text-xs text-gray-400">{asset.country}</span>
                  ) : null}
                </div>
                <h2 className="mt-3 text-base font-semibold text-[#0F1B2D]">{asset.title}</h2>
                {asset.description ? (
                  <p className="mt-1 text-sm text-gray-500">{asset.description}</p>
                ) : null}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-4">
                <span className="text-xs text-gray-400">{formatSize(asset.sizeBytes)}</span>
                <a
                  href={asset.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C6A96A] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#B8954F]"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
