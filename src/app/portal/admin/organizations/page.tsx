"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/portal/Button";

type Organization = {
  id: string; name: string; kind: string; country: string; description: string | null;
  website: string | null; published: boolean; members: { user: { email: string } }[];
};

export default function OrganizationsPage() {
  const [items, setItems] = useState<Organization[]>();
  const [editing, setEditing] = useState<Organization>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    const response = await fetch("/api/admin/organizations");
    if (!response.ok) throw new Error("Could not load organizations.");
    setItems((await response.json()).items);
  }
  useEffect(() => { load().catch((failure: Error) => setError(failure.message)); }, []);

  async function save(event: FormEvent<HTMLFormElement>, member = false) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (!member && editing) fields.set("kind", editing.kind);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/organizations", member ? {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: fields.get("id"), email: fields.get("email"), remove: fields.get("remove") === "on" }),
      } : { method: "POST", body: fields });
      if (!response.ok) throw new Error((await response.json()).error || "Save failed.");
      form.reset();
      if (!member) setEditing(undefined);
      await load();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Save failed."); }
    finally { setBusy(false); }
  }

  return <section className="space-y-5">
    <h1 className="text-2xl font-bold">Institutions and trusted partners</h1>
    <p className="text-sm text-gray-600">Add staff by verified account email. Staff use the <Link className="underline" href="/portal/login?from=%2Fportal%2Finstitution">institution sign-in</Link> to manage courses and assigned student applications.</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <form key={editing?.id || "create"} onSubmit={save} className="grid gap-3 rounded-xl border bg-white p-5 md:grid-cols-2">
      <h2 className="font-semibold md:col-span-2">{editing ? "Edit organization" : "Add organization"}</h2>
      <input name="id" type="hidden" value={editing?.id || ""} />
      <label className="block text-sm font-medium text-gray-700">Type
        <select name="kind" defaultValue={editing?.kind || "INSTITUTION"} disabled={!!editing} className="form-control form-select mt-1">
          <option value="INSTITUTION">Institution</option><option value="PARTNER">Trusted partner</option>
        </select>
      </label>
      <label className="block text-sm font-medium text-gray-700">Name
        <input name="name" required defaultValue={editing?.name} className="form-control mt-1" />
      </label>
      <label className="block text-sm font-medium text-gray-700">Country
        <input name="country" required defaultValue={editing?.country} className="form-control mt-1" />
      </label>
      <label className="block text-sm font-medium text-gray-700">Website
        <input name="website" type="url" defaultValue={editing?.website || ""} className="form-control mt-1" />
      </label>
      <label className="block text-sm font-medium text-gray-700">Description
        <textarea name="description" defaultValue={editing?.description || ""} className="form-control form-textarea mt-1" />
      </label>
      <label className="block text-sm font-medium text-gray-700">Image
        <input name="image" type="file" accept="image/png,image/jpeg,image/webp" className="form-file mt-1" />
      </label>
      <label className="flex items-center gap-2 text-sm text-gray-700"><input name="published" type="checkbox" className="form-checkbox" defaultChecked={editing?.published} /> Publish to directory</label>
      <div className="flex gap-2"><Button type="submit" disabled={busy}>Save organization</Button>
        {editing && <Button onClick={() => setEditing(undefined)}>Cancel edit</Button>}</div>
    </form>
    {!items && !error && <p role="status">Loading organizations…</p>}
    {items?.length === 0 && <p>No organizations yet.</p>}
    {items?.map((item) => <article key={item.id} className="space-y-2 rounded-xl border bg-white p-5">
      <div className="flex items-center justify-between"><h2 className="font-semibold">{item.name} · {item.country}</h2>
        <Button onClick={() => setEditing(item)}>Edit</Button></div>
      <p>{item.kind === "INSTITUTION" ? "Institution" : "Trusted partner"} · {item.published ? "Published" : "Draft"}</p>
      {item.kind === "INSTITUTION" && <form onSubmit={(event) => save(event, true)} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="id" value={item.id} />
        <label className="block text-sm font-medium text-gray-700">Member email
          <input name="email" type="email" required className="form-control mt-1" />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700"><input name="remove" type="checkbox" className="form-checkbox" /> Remove access</label>
        <Button type="submit" disabled={busy}>Update membership</Button>
      </form>}
      {item.members.length > 0 && <p className="text-sm">Members: {item.members.map((member) => member.user.email).join(", ")}</p>}
    </article>)}
  </section>;
}
