"use client";

import { FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/portal/Button";

type Template = { id: string; name: string; language: string; approvalStatus: string | null; category: string };
type Campaign = { id: string; templateName: string; status: string; recipientCount: number; targetAudience: string };
type Snapshot = {
  templates: Template[];
  campaigns: Campaign[];
  counts: { bulkLogId: string; status: string; _count: { _all: number } }[];
  recent: { id: string; status: string; templateName: string; createdAt: string; error?: string }[];
};
type Preview = { eligible: number; excluded: number };

async function request(method = "GET", body?: object) {
  const response = await fetch("/api/admin/whatsapp", {
    method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "WhatsApp request failed.");
  return result;
}

export default function AdminWhatsAppPage() {
  const [data, setData] = useState<Snapshot>();
  const [preview, setPreview] = useState<Preview>();
  const [templateId, setTemplateId] = useState("");
  const [audience, setAudience] = useState("APPROVED_AGENTS");
  const [campaignId, setCampaignId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { request().then(setData).catch((failure: Error) => setError(failure.message)); }, []);

  async function run(operation: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await operation(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "WhatsApp request failed."); }
    finally { setBusy(false); }
  }

  function saveTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    return run(async () => {
      await request("POST", {
        action: "template", name: fields.get("name"), metaTemplateName: fields.get("metaTemplateName"),
        language: fields.get("language"), isSystem: fields.get("isSystem") === "on",
        variables: String(fields.get("variables") ?? "").split(",").map((value) => value.trim()).filter(Boolean),
      });
      setData(await request());
    });
  }

  return (
    <main className="space-y-6 p-6">
      <h1 className="text-2xl font-bold">WhatsApp communications</h1>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!data && !error && <p role="status">Loading WhatsApp history…</p>}
      <form onSubmit={saveTemplate} className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-2">
        <h2 className="font-semibold md:col-span-2">Synchronize a Meta template</h2>
        <label className="block text-sm font-medium text-gray-700">Local name
          <input name="name" required className="form-control mt-1" />
        </label>
        <label className="block text-sm font-medium text-gray-700">Meta template name
          <input name="metaTemplateName" required className="form-control mt-1" />
        </label>
        <label className="block text-sm font-medium text-gray-700">Language
          <input name="language" defaultValue="en" required className="form-control mt-1" />
        </label>
        <label className="block text-sm font-medium text-gray-700">Variables, in order
          <input name="variables" placeholder="firstName, portalUrl" className="form-control mt-1" />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700"><input name="isSystem" type="checkbox" className="form-checkbox" /> Use for transactional events</label>
        <Button type="submit" disabled={busy}>Synchronize template</Button>
      </form>
      <section className="space-y-3 rounded-xl border bg-white p-5">
        <h2 className="font-semibold">New campaign</h2>
        <label className="block text-sm font-medium text-gray-700">Approved template <select value={templateId} onChange={(event) => { setTemplateId(event.target.value); setPreview(undefined); }} className="form-control form-select mt-1">
          <option value="">Choose template</option>
          {data?.templates.filter((item) => item.approvalStatus === "APPROVED").map((item) => (
            <option key={item.id} value={item.id}>{item.name} · {item.language} · {item.category}</option>
          ))}
        </select></label>
        <label className="block text-sm font-medium text-gray-700">Audience <select value={audience} onChange={(event) => { setAudience(event.target.value); setPreview(undefined); }} className="form-control form-select mt-1">
          <option value="APPROVED_AGENTS">Approved agents</option><option value="ALL_AGENTS">All agents</option>
          <option value="ALL_APPLICANTS">All applicants</option>
        </select></label>
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={busy || !templateId} onClick={() => run(async () => {
            const id = crypto.randomUUID();
            setCampaignId(id);
            setPreview(await request("POST", { action: "preview", id, templateId, audience }));
          })}>Preview audience</Button>
          {preview && <>
            <p role="status">{preview.eligible} eligible · {preview.excluded} excluded. Meta charges may apply.</p>
            <Button disabled={busy || !preview.eligible} onClick={() => run(async () => {
              await request("POST", { action: "send", id: campaignId, templateId, audience });
              setPreview(undefined);
              setData(await request());
            })}>Queue campaign</Button>
          </>}
        </div>
      </section>
      <section className="space-y-3 rounded-xl border bg-white p-5">
        <div className="flex justify-between"><h2 className="font-semibold">Campaign history</h2>
          <Button disabled={busy} onClick={() => run(async () => setData(await request()))}>Refresh</Button>
        </div>
        {data?.campaigns.length === 0 && <p>No campaigns yet.</p>}
        {data?.campaigns.map((campaign) => {
          const counts = data.counts.filter((count) => count.bulkLogId === campaign.id);
          return <div key={campaign.id} className="border-t py-2">
            <p>{campaign.templateName} · {campaign.targetAudience} · {campaign.recipientCount} recipients · {campaign.status}</p>
            <p>{counts.map((count) => `${count.status}: ${count._count._all}`).join(" · ")}</p>
            {counts.some((count) => count.status === "QUEUED") && <Button disabled={busy} onClick={() => run(async () => {
              await request("PATCH", { id: campaign.id }); setData(await request());
            })}>Cancel queued messages</Button>}
          </div>;
        })}
      </section>
      <section className="rounded-xl border bg-white p-5">
        <h2 className="font-semibold">Recent deliveries</h2>
        {data?.recent.length === 0 && <p>No recorded messages.</p>}
        {data?.recent.map((row) => <p key={row.id} className="border-t py-2">
          {row.templateName || "WhatsApp"} · {row.status} · {new Date(row.createdAt).toLocaleString()} {row.error && `· ${row.error}`}
        </p>)}
      </section>
    </main>
  );
}
