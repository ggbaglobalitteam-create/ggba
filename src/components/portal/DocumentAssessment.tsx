"use client";

import { useEffect, useState } from "react";
import { expiryStatus } from "@/lib/ocr/identity";
import { Button } from "./Button";

type Findings = {
  status: string; readability?: string; expiresOn?: string; confidence?: number; reason?: string;
};

const statusLabels: Record<string, string> = {
  QUEUED: "Assessment queued",
  PROCESSING: "Assessing document",
  ASSESSED: "Assessment complete",
  REVIEW: "Manual review needed",
};

export default function DocumentAssessment({ scope, id, fileUrl }: {
  scope: "APPLICATION" | "AGENT"; id: string; fileUrl: string;
}) {
  const [assessment, setAssessment] = useState<{ fileUrl: string | null; enabled: boolean; result: Findings | null }>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const current = assessment?.fileUrl === fileUrl ? assessment : undefined;
  const result = current?.result;
  const pending = result?.status === "QUEUED" || result?.status === "PROCESSING";

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const response = await fetch(`/api/admin/document-assessment?scope=${scope}&id=${encodeURIComponent(id)}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load assessment.");
        if (controller.signal.aborted) return;
        setAssessment(data);
        setMessage("");
        if (data.fileUrl === fileUrl && data.enabled && ["QUEUED", "PROCESSING"].includes(data.result?.status)) timer = setTimeout(load, 15_000);
      } catch (error) {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Could not load assessment.");
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [scope, id, fileUrl, refresh]);

  async function queue() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/document-assessment", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scope, id }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Could not queue assessment.");
      }
      setAssessment({ fileUrl, enabled: true, result: { status: "QUEUED" } });
      setRefresh((value) => value + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not queue assessment.");
    } finally {
      setBusy(false);
    }
  }

  const expiry = result?.expiresOn?.slice(0, 10);
  return (
    <div className="space-y-1">
      {result && <p role="status" className="text-xs">
        {statusLabels[result.status] ?? result.status}
        {result.readability === "TEXT_READABLE" ? " · Text readable" : result.readability ? " · Check scan quality" : ""}
        {result.confidence != null && ` · OCR confidence ${result.confidence}%`}
        {expiry && ` · ${expiryStatus(expiry)} (${expiry})`}
        {result.reason && ` · ${result.reason}`}
        {!pending && " · Confirm findings manually."}
      </p>}
      {current?.enabled === false && !result && <p className="text-xs">Automatic assessment is disabled.</p>}
      {current?.enabled && (!result || result.status === "REVIEW") && (
        <Button size="sm" variant="outline" isLoading={busy} onClick={queue}>
          {result ? "Retry assessment" : "Assess identity document"}
        </Button>
      )}
      {message && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="text-xs">{message}</p>
          <Button size="sm" variant="outline" onClick={() => setRefresh((value) => value + 1)}>Refresh result</Button>
        </div>
      )}
    </div>
  );
}
