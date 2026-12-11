import React from "react";

const families = {
    success: { labels: ["accepted", "approved", "active", "completed", "confirmed", "delivered", "published", "success", "verified"], color: "border-emerald-200 bg-emerald-50 text-emerald-800" },
    warning: { labels: ["pending", "requires info", "requires information", "queued", "unpaid"], color: "border-amber-200 bg-amber-50 text-amber-900" },
    info: { labels: ["under review", "in progress", "processing", "submitted"], color: "border-blue-200 bg-blue-50 text-blue-800" },
    danger: { labels: ["rejected", "failed", "revoked", "expired"], color: "border-rose-200 bg-rose-50 text-rose-800" },
};

export function StatusBadge({ status }: { status: string }) {
    const readable = status?.trim().replace(/_/g, " ") || "Unavailable";
    const normalized = readable.toLowerCase();
    const label = readable === readable.toUpperCase() ? normalized.replace(/^./, (letter) => letter.toUpperCase()) : readable;
    const tone = Object.values(families).find(({ labels }) => labels.includes(normalized));
    return (
        <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-tight ${tone?.color ?? "border-slate-200 bg-slate-50 text-slate-700"}`}>
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
            <span className="ui-wrap">{label}</span>
        </span>
    );
}
