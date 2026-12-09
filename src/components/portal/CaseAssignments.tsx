"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { UserCheck, Building2, FileText, ChevronDown, ChevronUp, X } from "lucide-react";
import { Button } from "./Button";
import { Card } from "./Card";
import { StatusBadge } from "./StatusBadge";
import { formatApplicationRef } from "@/lib/displayId";

export type AssignmentDocument = { id: string; name: string; fileUrl: string | null };

export type AssignableUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
};

export type AssignmentOrganization = {
  id: string;
  kind: string;
  name: string;
};

type AssignmentUpdate = {
  id: string;
  status: string;
  note: string | null;
  createdAt: string;
  author?: { firstName: string; lastName: string; role: string } | null;
};

type Assignment = {
  id: string;
  applicationId: string;
  instruction: string;
  revokedAt: string | null;
  createdAt: string;
  organization: { name: string } | null;
  assignee: { id: string; firstName: string; lastName: string; email: string; role: string } | null;
  assignedBy?: { firstName: string; lastName: string; email: string } | null;
  application: {
    id: string;
    status: string;
    destinationCountry: string;
    purpose: string;
    applicant?: { firstName: string; lastName: string; email: string } | null;
    documents: AssignmentDocument[];
  };
  updates: AssignmentUpdate[];
};

async function assignmentRequest(url: string, method: string, body?: object) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Could not update the assignment.");
  return result;
}

export function AssignmentComposer({
  applicationId,
  applicationIds,
  documents = [],
  onAssigned,
  onCancel,
}: {
  applicationId?: string;
  applicationIds?: string[];
  documents?: AssignmentDocument[];
  onAssigned?: () => void | Promise<void>;
  onCancel?: () => void;
}) {
  const [organizations, setOrganizations] = useState<AssignmentOrganization[]>([]);
  const [assignableUsers, setAssignableUsers] = useState<AssignableUser[]>([]);
  const [destination, setDestination] = useState<"user" | "organization">("user");
  const [selectedEmail, setSelectedEmail] = useState("");
  const [customEmailMode, setCustomEmailMode] = useState(false);
  const [organizationId, setOrganizationId] = useState("");
  const [instruction, setInstruction] = useState("");
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      assignmentRequest("/api/admin/organizations", "GET").catch(() => ({ items: [] })),
      assignmentRequest("/api/assignments?includeAssignees=1", "GET").catch(() => ({
        assignableUsers: [],
      })),
    ]).then(([orgRes, userRes]) => {
      if (!active) return;
      setOrganizations(Array.isArray(orgRes?.items) ? orgRes.items : []);
      setAssignableUsers(Array.isArray(userRes?.assignableUsers) ? userRes.assignableUsers : []);
    });
    return () => {
      active = false;
    };
  }, []);

  const privateDocs = documents.filter((doc) => doc.fileUrl?.startsWith("/api/secure-files/"));
  const isBulk = Boolean(applicationIds && applicationIds.length > 1);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await assignmentRequest("/api/assignments", "POST", {
        ...(applicationIds?.length ? { applicationIds } : { applicationId }),
        instruction,
        documentIds: isBulk ? [] : selectedDocs,
        ...(destination === "user"
          ? { assigneeEmail: selectedEmail.trim() }
          : { organizationId }),
      });
      setInstruction("");
      setSelectedDocs([]);
      setSelectedEmail("");
      setOrganizationId("");
      await onAssigned?.();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not assign application.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600">
          Assign To
          <select
            value={destination}
            onChange={(e) => setDestination(e.target.value as "user" | "organization")}
            className="form-control form-select mt-1 font-normal normal-case"
          >
            <option value="user">Specific User (Agent / Staff / User)</option>
            <option value="organization">Institution (student applications)</option>
          </select>
        </label>

        {destination === "user" ? (
          <div className="block text-xs font-semibold uppercase tracking-wider text-gray-600">
            <div className="flex items-center justify-between">
              <span>Verified User</span>
              {assignableUsers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomEmailMode((prev) => !prev);
                    setSelectedEmail("");
                  }}
                  className="text-[11px] font-medium normal-case text-[#C6A96A] hover:underline"
                >
                  {customEmailMode ? "Pick from list" : "Type email manually"}
                </button>
              )}
            </div>
            {!customEmailMode && assignableUsers.length > 0 ? (
              <select
                required
                value={selectedEmail}
                onChange={(e) => setSelectedEmail(e.target.value)}
                className="form-control form-select mt-1 font-normal normal-case"
              >
                <option value="">Select verified user…</option>
                {assignableUsers.map((u) => (
                  <option key={u.id} value={u.email}>
                    {`${u.firstName} ${u.lastName}`.trim() || u.email} ({u.role}) — {u.email}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="email"
                required
                value={selectedEmail}
                onChange={(e) => setSelectedEmail(e.target.value)}
                placeholder="user@example.com"
                className="form-control mt-1 font-normal normal-case"
              />
            )}
          </div>
        ) : (
          <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600">
            Institution
            <select
              required
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
              className="form-control form-select mt-1 font-normal normal-case"
            >
              <option value="">Choose institution…</option>
              {organizations
                .filter((item) => item.kind === "INSTITUTION")
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>

      <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600">
        Required Action / Instructions
        <textarea
          required
          rows={3}
          maxLength={500}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="Specify what action or update is required from the assignee…"
          className="form-control form-textarea mt-1 font-normal normal-case"
        />
      </label>

      {!isBulk && privateDocs.length > 0 && (
        <fieldset className="rounded-xl border border-gray-200 bg-[#F8FAFC] p-3">
          <legend className="px-1 text-xs font-semibold text-gray-700">
            Share Private Documents (optional)
          </legend>
          {destination === "organization" && (
            <p className="mb-2 text-xs text-gray-600">Select the submitted application form PDF if the institution needs the full form.</p>
          )}
          <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {privateDocs.map((doc) => (
              <label key={doc.id} className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  className="form-checkbox"
                  checked={selectedDocs.includes(doc.id)}
                  onChange={(e) =>
                    setSelectedDocs((prev) =>
                      e.target.checked ? [...prev, doc.id] : prev.filter((d) => d !== doc.id)
                    )
                  }
                />
                <span className="truncate">{doc.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {onCancel && (
          <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={busy}>
            <X className="w-3.5 h-3.5 mr-1" /> Cancel
          </Button>
        )}
        <Button type="submit" size="sm" disabled={busy}>
          <UserCheck className="w-3.5 h-3.5 mr-1.5" />
          {busy
            ? "Assigning…"
            : applicationIds && applicationIds.length > 1
              ? `Assign ${applicationIds.length} Applications`
              : "Assign Application"}
        </Button>
      </div>
    </form>
  );
}

export default function CaseAssignments({
  applicationId,
  documents = [],
  institution = false,
}: {
  applicationId?: string;
  documents?: AssignmentDocument[];
  institution?: boolean;
}) {
  const [items, setItems] = useState<Assignment[]>();
  const [composerOpen, setComposerOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const endpoint = applicationId
    ? `/api/assignments?applicationId=${encodeURIComponent(applicationId)}`
    : institution ? "/api/assignments?institution=1" : "/api/assignments";

  const loadAssignments = useCallback(async () => {
    try {
      const result = await assignmentRequest(endpoint, "GET");
      setItems(Array.isArray(result.items) ? result.items : []);
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not load assignments.");
    }
  }, [endpoint]);

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  async function mutate(method: string, body: object) {
    setBusy(true);
    setError("");
    try {
      await assignmentRequest("/api/assignments", method, body);
      await loadAssignments();
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update the assignment.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-5 sm:p-6 border-0 ring-1 ring-gray-200 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F1B2D]">
            {applicationId ? "Application Assignments" : institution ? "Assigned student applications" : "Assigned Work & Action Updates"}
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {applicationId
              ? "Assign this application to a verified user or partner institution and track their status updates."
              : institution
                ? "Review student cases and the documents GGBA shared with your institution. Post progress or an admission decision for GGBA to review."
                : "Review applications assigned to you for action, inspect shared documents, and post status updates."}
          </p>
        </div>

        {applicationId && (
          <Button
            type="button"
            size="sm"
            variant={composerOpen ? "outline" : "primary"}
            onClick={() => setComposerOpen((prev) => !prev)}
          >
            <UserCheck className="w-4 h-4 mr-1.5" />
            {composerOpen ? "Hide Assign Form" : "Assign User / Institution"}
            {composerOpen ? (
              <ChevronUp className="w-3.5 h-3.5 ml-1" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 ml-1" />
            )}
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      {applicationId && composerOpen && (
        <div className="rounded-xl border border-[#C6A96A]/35 bg-[#F8FAFC] p-4">
          <AssignmentComposer
            applicationId={applicationId}
            documents={documents}
            onAssigned={async () => {
              await loadAssignments();
              setComposerOpen(false);
            }}
            onCancel={() => setComposerOpen(false)}
          />
        </div>
      )}

      {!items && !error && (
        <p role="status" className="text-sm text-gray-500">
          Loading assignments…
        </p>
      )}

      {items?.length === 0 && (
        <p className="text-sm text-gray-500">
          {applicationId ? "No active or past assignments for this application yet." : institution ? "GGBA has not assigned any student applications to your institution yet." : "No active applications assigned to you."}
        </p>
      )}

      <div className="divide-y divide-gray-100">
        {items?.map((item) => {
          const applicantName = `${item.application.applicant?.firstName || ""} ${item.application.applicant?.lastName || ""}`.trim();
          const latestStatus = item.updates[0]?.status ?? "ASSIGNED";
          const assigneeLabel =
            item.organization?.name ||
            (item.assignee
              ? `${item.assignee.firstName} ${item.assignee.lastName} (${item.assignee.email})`
              : "Assigned User");

          return (
            <article key={item.id} className="space-y-3 py-4 first:pt-2 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#0F1B2D] bg-slate-100 px-2 py-0.5 rounded">
                      {formatApplicationRef(item.applicationId)}
                    </span>
                    <span className="font-semibold text-sm text-gray-900">
                      {applicantName ? `${applicantName} · ` : ""}
                      {item.application.destinationCountry} · {item.application.purpose}
                    </span>
                    <StatusBadge status={(item.revokedAt ? "REVOKED" : latestStatus).replaceAll("_", " ")} />
                  </div>
                  <p className="text-xs text-gray-500 flex items-center gap-1.5">
                    {item.organization ? <Building2 className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                    <span>{assigneeLabel}</span>
                    <span>· Assigned {new Date(item.createdAt).toLocaleString()}</span>
                    {institution && <span>· GGBA status {item.application.status.replaceAll("_", " ").toLowerCase()}</span>}
                  </p>
                </div>

                {!item.revokedAt && applicationId && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => mutate("PATCH", { action: "revoke", id: item.id })}
                    className="text-rose-600 border-rose-200 hover:bg-rose-50"
                  >
                    Revoke Access
                  </Button>
                )}
              </div>

              <div className="rounded-lg bg-[#F6F8FB] px-3.5 py-2.5 text-sm text-gray-800 border border-gray-100">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-0.5">
                  Required Action
                </span>
                {item.instruction}
              </div>

              {institution && item.application.documents.length === 0 && <p className="text-xs text-gray-600">GGBA has not shared any documents for this application.</p>}
              {item.application.documents.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {item.application.documents.map(
                    (doc) =>
                      doc.fileUrl && (
                        <a
                          key={doc.id}
                          href={doc.fileUrl}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0F1B2D] hover:border-[#C6A96A] hover:text-[#C6A96A]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {doc.name}
                        </a>
                      )
                  )}
                </div>
              )}

              {item.updates.length > 0 && (
                <div className="space-y-1.5 pl-3 border-l-2 border-[#C6A96A]/40">
                  {item.updates.map((update) => {
                    const authorName = update.author
                      ? `${update.author.firstName} ${update.author.lastName}`.trim()
                      : "";
                    return (
                      <div key={update.id} className="text-xs text-gray-600">
                        <span className="font-semibold text-[#0F1B2D]">
                          {update.status.replaceAll("_", " ")}
                        </span>
                        {authorName && <span> by {authorName}</span>}
                        <span className="text-gray-400"> · {new Date(update.createdAt).toLocaleString()}</span>
                        {update.note && <p className="text-gray-700 mt-0.5">{update.note}</p>}
                      </div>
                    );
                  })}
                </div>
              )}

              {!item.revokedAt && !applicationId && (
                <form
                  className="rounded-xl border border-gray-200 bg-[#F8FAFC] p-3.5 space-y-3"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const form = event.currentTarget;
                    const fields = new FormData(form);
                    if (
                      await mutate("PATCH", {
                        action: "update",
                        id: item.id,
                        status: fields.get("status"),
                        note: fields.get("note"),
                        institution,
                      })
                    ) {
                      form.reset();
                    }
                  }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block text-xs font-semibold text-gray-600">
                      Status
                      <select name="status" className="form-control form-select mt-1">
                        <option value="IN_PROGRESS">In progress</option>
                        <option value="REQUIRES_INFO">Requires information</option>
                        <option value="COMPLETED">Completed</option>
                        {institution && <>
                          <option value="ADMISSION_OFFERED">Admission offered</option>
                          <option value="ADMISSION_DECLINED">Admission declined</option>
                        </>}
                      </select>
                    </label>
                    <label className="block sm:col-span-2 text-xs font-semibold text-gray-600">
                      Update Note
                      <textarea
                        name="note"
                        rows={2}
                        maxLength={2000}
                        placeholder="Add your update or action details…"
                        className="form-control form-textarea mt-1"
                      />
                    </label>
                  </div>
                  <div className="flex justify-end">
                    <Button disabled={busy} size="sm" type="submit">
                      Post Update
                    </Button>
                  </div>
                </form>
              )}
            </article>
          );
        })}
      </div>
    </Card>
  );
}
