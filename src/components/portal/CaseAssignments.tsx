"use client";

import { FormEvent, useEffect, useState } from "react";
import { Button } from "./Button";

type Document = { id: string; name: string; fileUrl: string | null };
type Assignment = {
  id: string; applicationId: string; instruction: string; revokedAt: string | null;
  organization: { name: string } | null;
  assignee: { firstName: string; lastName: string } | null;
  application: { status: string; destinationCountry: string; purpose: string; documents: Document[] };
  updates: { id: string; status: string; note: string | null; createdAt: string }[];
};

async function assignmentRequest(url: string, method: string, body?: object) {
  const response = await fetch(url, {
    method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not update the assignment.");
  return result;
}

export default function CaseAssignments({ applicationId, documents = [] }: { applicationId?: string; documents?: Document[] }) {
  const [items, setItems] = useState<Assignment[]>();
  const [organizations, setOrganizations] = useState<{ id: string; kind: string; name: string }[]>([]);
  const [destination, setDestination] = useState("user");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const endpoint = applicationId ? `/api/assignments?applicationId=${encodeURIComponent(applicationId)}` : "/api/assignments";

  useEffect(() => {
    assignmentRequest(endpoint, "GET").then((result) => setItems(result.items))
      .catch((failure: Error) => setError(failure.message));
    if (applicationId) assignmentRequest("/api/admin/organizations", "GET").then((result) => setOrganizations(result.items))
      .catch((failure: Error) => setError(failure.message));
  }, [applicationId, endpoint]);

  async function mutate(method: string, body: object) {
    setBusy(true);
    setError("");
    try {
      await assignmentRequest("/api/assignments", method, body);
      setItems((await assignmentRequest(endpoint, "GET")).items);
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update the assignment.");
      return false;
    } finally { setBusy(false); }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const success = await mutate("POST", {
      applicationId, instruction: fields.get("instruction"), documentIds: fields.getAll("document"),
      ...(destination === "user" ? { assigneeEmail: fields.get("assignee") } : { organizationId: fields.get("organization") }),
    });
    if (success) form.reset();
  }

  return (
    <section className="space-y-4 rounded-xl border bg-white p-5">
      <h2 className="text-lg font-semibold">Application assignments</h2>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {applicationId && <form onSubmit={create} className="grid gap-3">
        <label>Assign to <select value={destination} onChange={(event) => setDestination(event.target.value)}>
          <option value="user">User</option><option value="organization">Institution</option>
        </select></label>
        {destination === "user"
          ? <label>Verified account email <input name="assignee" type="email" required className="block rounded border" /></label>
          : <label>Institution <select name="organization" required><option value="">Choose institution</option>
            {organizations.filter((item) => item.kind === "INSTITUTION").map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}</select></label>}
        <label>Required action <textarea name="instruction" required maxLength={500} className="block w-full rounded border" /></label>
        {documents.some((doc) => doc.fileUrl?.startsWith("/api/secure-files/")) && <fieldset>
          <legend>Share these documents</legend>
          {documents.filter((doc) => doc.fileUrl?.startsWith("/api/secure-files/")).map((doc) => (
            <label key={doc.id} className="block"><input type="checkbox" name="document" value={doc.id} /> {doc.name}</label>
          ))}
        </fieldset>}
        <Button type="submit" disabled={busy}>Assign application</Button>
      </form>}
      {!items && !error && <p role="status">Loading assignments…</p>}
      {items?.length === 0 && <p>No assignments.</p>}
      {items?.map((item) => <article key={item.id} className="space-y-2 border-t py-3">
        <p className="font-semibold">{item.application.destinationCountry} · {item.application.purpose} · {item.application.status}</p>
        <p>{item.instruction}</p>
        <p className="text-sm text-gray-600">{item.organization?.name || (item.assignee && `${item.assignee.firstName} ${item.assignee.lastName}`)}
          {item.revokedAt && " · Access revoked"}</p>
        {item.application.documents.map((doc) => doc.fileUrl && (
          <a key={doc.id} href={doc.fileUrl} className="block underline">{doc.name}</a>
        ))}
        {item.updates.map((update) => <p key={update.id} className="text-sm">{update.status.replaceAll("_", " ")} · {new Date(update.createdAt).toLocaleString()} {update.note && `· ${update.note}`}</p>)}
        {!item.revokedAt && (applicationId
          ? <Button disabled={busy} onClick={() => mutate("PATCH", { action: "revoke", id: item.id })}>Revoke access</Button>
          : <form className="space-y-2" onSubmit={async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const fields = new FormData(form);
            if (await mutate("PATCH", { action: "update", id: item.id, status: fields.get("status"), note: fields.get("note") })) form.reset();
          }}>
            <label>Status <select name="status"><option value="IN_PROGRESS">In progress</option>
              <option value="REQUIRES_INFO">Requires information</option><option value="COMPLETED">Completed</option>
            </select></label>
            <label className="block">Update <textarea name="note" maxLength={2000} className="block w-full rounded border" /></label>
            <Button disabled={busy} type="submit">Post update</Button>
          </form>)}
      </article>)}
    </section>
  );
}
