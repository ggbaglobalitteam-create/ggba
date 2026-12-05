"use client";

import { useState } from "react";
import { Button } from "./Button";

type Findings = {
  status: string; readability?: string; expiresOn?: string; confidence?: number; reason?: string;
};

export default function DocumentAssessment({ scope, id }: { scope: "APPLICATION" | "AGENT"; id: string }) {
  const [result, setResult] = useState<Findings | null>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(queue: boolean) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(queue ? "/api/admin/document-assessment" : `/api/admin/document-assessment?scope=${scope}&id=${encodeURIComponent(id)}`, queue ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scope, id }),
      } : undefined);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load assessment.");
      if (queue) setMessage("Assessment requested. Check the result after processing.");
      else {
        setResult(data.result);
        if (!data.enabled) setMessage("OCR is disabled.");
        else if (!data.result) setMessage("No assessment requested.");
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Assessment failed."); }
    finally { setBusy(false); }
  }
  return <div className="space-y-1">
    <div className="flex gap-2">
      <Button size="sm" variant="outline" disabled={busy} onClick={() => run(true)}>Assess identity document</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => run(false)}>Check result</Button>
    </div>
    {message && <p role="status" className="text-xs">{message}</p>}
    {result && <p role="status" className="text-xs">
      {result.status} {result.readability === "TEXT_READABLE" ? "· Text readable" : result.readability ? "· Review image quality" : ""}
      {result.confidence != null && ` · OCR confidence ${result.confidence}%`}
      {result.expiresOn && ` · Possible expiry ${result.expiresOn.slice(0, 10)}`}
      {result.reason && ` · ${result.reason}`} · Confirm findings manually.
    </p>}
  </div>;
}
