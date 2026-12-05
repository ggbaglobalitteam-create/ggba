"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Edit3,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/portal/Button";

type WhatsAppTemplateRecord = {
  id: string;
  name: string;
  metaTemplateName: string;
  language: string;
  category: string;
  body: string;
  headerText: string | null;
  footerText: string | null;
  variables: string[];
  isSystem: boolean;
  approvalStatus: string | null;
  metaTemplateId: string | null;
  rejectionReason: string | null;
  submittedAt: string | null;
  updatedAt: string;
};

type Config = {
  sendingEnabled: boolean;
  metaConfigured: boolean;
  variables: string[];
  systemEvents: { key: string; label: string }[];
};

type Campaign = {
  id: string;
  templateName: string;
  status: string;
  recipientCount: number;
  targetAudience: string;
};

type CampaignCount = { bulkLogId: string | null; status: string; _count: { _all: number } };
type Delivery = { id: string; status: string; templateName: string | null; createdAt: string; error?: string | null };
type Preview = { eligible: number; excluded: number };

type TemplateForm = {
  name: string;
  metaTemplateName: string;
  language: string;
  category: string;
  headerText: string;
  body: string;
  footerText: string;
  variables: string;
  isSystem: boolean;
};

const EMPTY_FORM: TemplateForm = {
  name: "",
  metaTemplateName: "",
  language: "en_US",
  category: "UTILITY",
  headerText: "",
  body: "",
  footerText: "",
  variables: "",
  isSystem: false,
};

async function request<T>(url: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "WhatsApp request failed.");
  return result as T;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 100);
}

function statusStyle(status: string | null) {
  switch ((status ?? "").toUpperCase()) {
    case "APPROVED":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "PENDING":
    case "IN_APPEAL":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "REJECTED":
    case "DISABLED":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "DRAFT":
      return "bg-slate-100 text-slate-600 border-slate-200";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

function StatusBadge({ status }: { status: string | null }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusStyle(status)}`}>
      {status === "APPROVED" ? <CheckCircle2 size={12} /> : <Clock3 size={12} />}
      {status || "DRAFT"}
    </span>
  );
}

function placeholders(body: string) {
  return Array.from(new Set(Array.from(body.matchAll(/\{\{\s*(\d+)\s*\}\}/g), (match) => Number(match[1])))).sort(
    (a, b) => a - b
  );
}

export default function AdminWhatsAppPage() {
  const [templates, setTemplates] = useState<WhatsAppTemplateRecord[]>([]);
  const [config, setConfig] = useState<Config>();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [counts, setCounts] = useState<CampaignCount[]>([]);
  const [recent, setRecent] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TemplateForm>(EMPTY_FORM);

  const [preview, setPreview] = useState<Preview>();
  const [templateId, setTemplateId] = useState("");
  const [audience, setAudience] = useState("APPROVED_AGENTS");
  const [campaignId, setCampaignId] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [templateData, campaignData] = await Promise.all([
        request<{ templates: WhatsAppTemplateRecord[]; config: Config }>("/api/admin/whatsapp/templates"),
        request<{ campaigns: Campaign[]; counts: CampaignCount[]; recent: Delivery[] }>("/api/admin/whatsapp"),
      ]);
      setTemplates(templateData.templates);
      setConfig(templateData.config);
      setCampaigns(campaignData.campaigns);
      setCounts(campaignData.counts);
      setRecent(campaignData.recent);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not load WhatsApp data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function run(operation: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await operation();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "WhatsApp request failed.");
    } finally {
      setBusy(false);
    }
  }

  const editingTemplate = editingId ? templates.find((item) => item.id === editingId) : undefined;
  const locked =
    Boolean(editingTemplate?.metaTemplateId) &&
    ["APPROVED", "PENDING", "IN_APPEAL"].includes((editingTemplate?.approvalStatus ?? "").toUpperCase());

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setNotice("");
    setFormOpen(true);
  }

  function openEdit(template: WhatsAppTemplateRecord) {
    setEditingId(template.id);
    setForm({
      name: template.name,
      metaTemplateName: template.metaTemplateName,
      language: template.language,
      category: template.category,
      headerText: template.headerText ?? "",
      body: template.body,
      footerText: template.footerText ?? "",
      variables: template.variables.join(", "),
      isSystem: template.isSystem,
    });
    setNotice("");
    setFormOpen(true);
  }

  function toggleSystem(checked: boolean) {
    setForm((current) => ({
      ...current,
      isSystem: checked,
      name: checked && !current.name ? config?.systemEvents[0]?.key ?? "" : current.name,
    }));
  }

  function payload() {
    return {
      name: form.name.trim(),
      metaTemplateName: form.metaTemplateName.trim() || slugify(form.name),
      language: form.language.trim(),
      category: form.category,
      headerText: form.headerText.trim() || null,
      footerText: form.footerText.trim() || null,
      body: form.body,
      variables: form.variables.split(",").map((value) => value.trim()).filter(Boolean),
      isSystem: form.isSystem,
    };
  }

  function persistTemplate(submit: boolean) {
    return run(async () => {
      const body = payload();
      const saved = editingId
        ? await request<WhatsAppTemplateRecord>(`/api/admin/whatsapp/templates/${editingId}`, "PATCH", body)
        : await request<WhatsAppTemplateRecord>("/api/admin/whatsapp/templates", "POST", body);

      if (submit) {
        await request<WhatsAppTemplateRecord>(`/api/admin/whatsapp/templates/${saved.id}`, "POST", {
          action: "submit",
        });
        setNotice("Template saved and submitted to Meta for review.");
      } else {
        setNotice("Template saved as a draft.");
      }

      setFormOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await load();
    });
  }

  function submitTemplate(template: WhatsAppTemplateRecord) {
    return run(async () => {
      await request(`/api/admin/whatsapp/templates/${template.id}`, "POST", { action: "submit" });
      setNotice("Template submitted to Meta for review.");
      await load();
    });
  }

  function syncTemplate(template: WhatsAppTemplateRecord) {
    return run(async () => {
      await request(`/api/admin/whatsapp/templates/${template.id}`, "POST", { action: "sync" });
      setNotice("Template status refreshed from Meta.");
      await load();
    });
  }

  function deleteTemplate(template: WhatsAppTemplateRecord) {
    if (
      !window.confirm(
        `Delete the local template “${template.name}”?${
          template.metaTemplateId ? " The copy at Meta is kept." : ""
        }`
      )
    ) {
      return;
    }
    return run(async () => {
      await request(`/api/admin/whatsapp/templates/${template.id}`, "DELETE");
      setNotice("Template deleted.");
      await load();
    });
  }

  const approved = templates.filter((item) => item.approvalStatus === "APPROVED");
  const detected = placeholders(form.body);

  return (
    <main className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[#0F1B2D]">
            <MessageSquare className="h-6 w-6 text-[#C6A96A]" /> WhatsApp communications
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-500">
            Create and edit templates, submit them to Meta for approval, keep their status in sync,
            then send consent-based campaigns.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold ${config?.metaConfigured ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
            <ShieldCheck size={13} /> Meta {config?.metaConfigured ? "configured" : "not configured"}
          </span>
          <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold ${config?.sendingEnabled ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
            Sending {config?.sendingEnabled ? "enabled" : "disabled"}
          </span>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </div>

      {!config?.metaConfigured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          You can create and edit drafts now. To submit a template to Meta, set
          <code className="mx-1 rounded bg-white/70 px-1.5 py-0.5 text-xs">WHATSAPP_API_VERSION</code>,
          <code className="mx-1 rounded bg-white/70 px-1.5 py-0.5 text-xs">WHATSAPP_BUSINESS_ACCOUNT_ID</code> and
          <code className="mx-1 rounded bg-white/70 px-1.5 py-0.5 text-xs">WHATSAPP_ACCESS_TOKEN</code>.
        </div>
      )}

      {!config?.sendingEnabled && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          Sending is disabled (<code className="text-xs">WHATSAPP_ENABLED=false</code>). Templates and
          campaigns can still be prepared safely.
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
        </div>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#0F1B2D]">Templates</h2>
            <p className="text-xs text-gray-500">
              Meta reviews each submitted template. Approved templates appear in the campaign selector.
            </p>
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" /> New template
          </Button>
        </div>

        {formOpen && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void persistTemplate(false);
            }}
            className="rounded-xl border border-[#C6A96A]/40 bg-white p-5 shadow-sm"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-[#0F1B2D]">
                  {editingTemplate ? "Edit template" : "Create template"}
                </h3>
                <p className="mt-1 text-xs text-gray-500">
                  Use <code>{"{{1}}"}</code>, <code>{"{{2}}"}</code>… in the body and map them below in order.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-100"
                aria-label="Close template form"
              >
                <X size={18} />
              </button>
            </div>

            {locked && (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                This template is already with Meta. Only its local name and system flag can be changed here.
                Create a new template for content changes.
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-medium text-gray-700">
                {form.isSystem ? "System event key" : "Template name"}
                {form.isSystem ? (
                  <select
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                    className="form-control form-select mt-1"
                    disabled={locked}
                    required
                  >
                    <option value="">Choose event</option>
                    {config?.systemEvents.map((event) => (
                      <option key={event.key} value={event.key}>
                        {event.key} — {event.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                    onBlur={() => {
                      if (!form.metaTemplateName) {
                        setForm((current) => ({ ...current, metaTemplateName: slugify(current.name) }));
                      }
                    }}
                    className="form-control mt-1"
                    placeholder="e.g. October intake update"
                    maxLength={100}
                    required
                  />
                )}
              </label>

              <label className="block text-sm font-medium text-gray-700">
                Meta template name
                <input
                  value={form.metaTemplateName}
                  onChange={(event) => setForm({ ...form, metaTemplateName: event.target.value })}
                  className="form-control mt-1 font-mono text-xs"
                  placeholder="october_intake_update"
                  maxLength={100}
                  disabled={locked}
                  required
                />
                <span className="mt-1 block text-[11px] font-normal text-gray-400">
                  Lowercase letters, numbers and underscores. Cannot be reused for the same language.
                </span>
              </label>

              <label className="block text-sm font-medium text-gray-700">
                Language
                <input
                  value={form.language}
                  onChange={(event) => setForm({ ...form, language: event.target.value })}
                  className="form-control mt-1"
                  placeholder="en_US"
                  disabled={locked}
                  required
                />
                <span className="mt-1 block text-[11px] font-normal text-gray-400">
                  Use a Meta code such as <code>en</code> or <code>en_US</code>.
                </span>
              </label>

              <label className="block text-sm font-medium text-gray-700">
                Category
                <select
                  value={form.category}
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                  className="form-control form-select mt-1"
                  disabled={locked}
                >
                  <option value="UTILITY">Utility (transactional)</option>
                  <option value="MARKETING">Marketing</option>
                </select>
              </label>

              <label className="block text-sm font-medium text-gray-700 md:col-span-2">
                Header text <span className="font-normal text-gray-400">(optional, max 60)</span>
                <input
                  value={form.headerText}
                  onChange={(event) => setForm({ ...form, headerText: event.target.value })}
                  className="form-control mt-1"
                  maxLength={60}
                  disabled={locked}
                />
              </label>

              <label className="block text-sm font-medium text-gray-700 md:col-span-2">
                Body
                <textarea
                  value={form.body}
                  onChange={(event) => setForm({ ...form, body: event.target.value })}
                  className="form-control form-textarea mt-1 min-h-[130px]"
                  placeholder={"Hello {{1}}, your GGBA Global application is ready. Continue here: {{2}}"}
                  maxLength={1024}
                  disabled={locked}
                  required
                />
                <span className="mt-1 block text-[11px] font-normal text-gray-400">
                  Detected placeholders: {detected.length > 0 ? detected.map((number) => `{{${number}}}`).join(", ") : "none"}
                </span>
              </label>

              <label className="block text-sm font-medium text-gray-700 md:col-span-2">
                Footer text <span className="font-normal text-gray-400">(optional, max 60)</span>
                <input
                  value={form.footerText}
                  onChange={(event) => setForm({ ...form, footerText: event.target.value })}
                  className="form-control mt-1"
                  maxLength={60}
                  disabled={locked}
                />
              </label>

              <label className="block text-sm font-medium text-gray-700 md:col-span-2">
                Variables, in order
                <input
                  value={form.variables}
                  onChange={(event) => setForm({ ...form, variables: event.target.value })}
                  className="form-control mt-1"
                  placeholder="firstName, portalUrl"
                  disabled={locked}
                />
                <span className="mt-1 block text-[11px] font-normal text-gray-400">
                  Comma-separated. Supported: {(config?.variables ?? ["firstName", "portalUrl"]).join(", ")}.
                  Leave empty for a static template.
                </span>
              </label>

              <label className="flex items-center gap-2 text-sm text-gray-700 md:col-span-2">
                <input
                  type="checkbox"
                  className="form-checkbox"
                  checked={form.isSystem}
                  onChange={(event) => toggleSystem(event.target.checked)}
                />
                Use for transactional events (name must be a system event key)
              </label>

              {form.body && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 md:col-span-2">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-400">Preview</p>
                  {form.headerText && <p className="mb-1 font-semibold">{form.headerText}</p>}
                  <p className="whitespace-pre-line">{form.body}</p>
                  {form.footerText && <p className="mt-2 text-xs text-slate-400">{form.footerText}</p>}
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                Save draft
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy || !config?.metaConfigured || locked}
                title={!config?.metaConfigured ? "Configure Meta credentials to submit" : undefined}
                onClick={() => void persistTemplate(true)}
              >
                <Send className="mr-2 h-4 w-4" /> Save &amp; submit to Meta
              </Button>
              <Button type="button" variant="ghost" onClick={() => setFormOpen(false)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </form>
        )}

        {loading && templates.length === 0 && <p className="text-sm text-gray-500">Loading templates…</p>}
        {!loading && templates.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            <MessageSquare className="mx-auto h-8 w-8 text-[#C6A96A]" />
            <p className="mt-3 font-semibold text-[#0F1B2D]">No WhatsApp templates yet</p>
            <p className="mt-1 text-sm text-gray-500">
              Create a draft, submit it to Meta, then sync until it is approved.
            </p>
            <Button className="mt-4" size="sm" onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" /> Create the first template
            </Button>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {templates.map((template) => {
            const canSubmit = ["DRAFT", "REJECTED", ""].includes((template.approvalStatus ?? "").toUpperCase());
            return (
              <article
                key={template.id}
                className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-[#0F1B2D]">{template.name}</h3>
                    <p className="truncate font-mono text-[11px] text-gray-400">
                      {template.metaTemplateName} · {template.language}
                    </p>
                  </div>
                  <StatusBadge status={template.approvalStatus} />
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                  <span className="rounded-full bg-slate-100 px-2 py-1 font-medium text-slate-600">
                    {template.category}
                  </span>
                  {template.isSystem && (
                    <span className="rounded-full bg-[#C6A96A]/15 px-2 py-1 font-medium text-[#8a6f32]">
                      System
                    </span>
                  )}
                  <span className="rounded-full bg-slate-100 px-2 py-1 font-medium text-slate-600">
                    {template.variables.length} variable{template.variables.length === 1 ? "" : "s"}
                  </span>
                </div>

                <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm leading-relaxed text-gray-600">
                  {template.body}
                </p>

                {template.rejectionReason && (
                  <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    Rejected: {template.rejectionReason}
                  </p>
                )}

                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <Button size="sm" variant="outline" onClick={() => openEdit(template)}>
                    <Edit3 className="mr-1.5 h-3.5 w-3.5" /> Edit
                  </Button>
                  {canSubmit && (
                    <Button
                      size="sm"
                      disabled={busy || !config?.metaConfigured}
                      onClick={() => void submitTemplate(template)}
                      title={!config?.metaConfigured ? "Configure Meta credentials to submit" : undefined}
                    >
                      <Send className="mr-1.5 h-3.5 w-3.5" /> Submit
                    </Button>
                  )}
                  {template.metaTemplateId && (
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => void syncTemplate(template)}>
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Sync
                    </Button>
                  )}
                  <Button size="sm" variant="danger" disabled={busy} onClick={() => void deleteTemplate(template)}>
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="space-y-3 rounded-xl border bg-white p-5">
        <h2 className="font-semibold text-[#0F1B2D]">New campaign</h2>
        <p className="text-xs text-gray-500">
          Only Meta-approved templates can be sent. Recipients must have granted consent for the template category.
        </p>
        <label className="block text-sm font-medium text-gray-700">
          Approved template
          <select
            value={templateId}
            onChange={(event) => {
              setTemplateId(event.target.value);
              setPreview(undefined);
            }}
            className="form-control form-select mt-1"
          >
            <option value="">Choose template</option>
            {approved.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.language} · {item.category}
              </option>
            ))}
          </select>
          {approved.length === 0 && (
            <span className="mt-1 block text-[11px] font-normal text-amber-600">
              No approved templates yet. Submit one above and sync its status.
            </span>
          )}
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Audience
          <select
            value={audience}
            onChange={(event) => {
              setAudience(event.target.value);
              setPreview(undefined);
            }}
            className="form-control form-select mt-1"
          >
            <option value="APPROVED_AGENTS">Approved agents</option>
            <option value="ALL_AGENTS">All agents</option>
            <option value="ALL_APPLICANTS">All applicants</option>
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={busy || !templateId}
            onClick={() =>
              run(async () => {
                const id = crypto.randomUUID();
                setCampaignId(id);
                setPreview(await request<Preview>("/api/admin/whatsapp", "POST", { action: "preview", id, templateId, audience }));
              })
            }
          >
            Preview audience
          </Button>
          {preview && (
            <>
              <p role="status" className="text-sm text-gray-600">
                {preview.eligible} eligible · {preview.excluded} excluded. Meta charges may apply.
              </p>
              <Button
                disabled={busy || !preview.eligible}
                onClick={() =>
                  run(async () => {
                    await request("/api/admin/whatsapp", "POST", { action: "send", id: campaignId, templateId, audience });
                    setPreview(undefined);
                    setNotice("Campaign queued.");
                    await load();
                  })
                }
              >
                Queue campaign
              </Button>
            </>
          )}
        </div>
      </section>

      <section className="space-y-3 rounded-xl border bg-white p-5">
        <h2 className="font-semibold text-[#0F1B2D]">Campaign history</h2>
        {campaigns.length === 0 && <p className="text-sm text-gray-500">No campaigns yet.</p>}
        {campaigns.map((campaign) => {
          const campaignCounts = counts.filter((count) => count.bulkLogId === campaign.id);
          return (
            <div key={campaign.id} className="border-t py-3">
              <p className="text-sm text-gray-700">
                {campaign.templateName} · {campaign.targetAudience} · {campaign.recipientCount} recipients ·{" "}
                <span className="font-semibold">{campaign.status}</span>
              </p>
              <p className="mt-1 text-xs text-gray-500">
                {campaignCounts.map((count) => `${count.status}: ${count._count._all}`).join(" · ") || "No delivery rows yet."}
              </p>
              {campaignCounts.some((count) => count.status === "QUEUED") && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await request("/api/admin/whatsapp", "PATCH", { id: campaign.id });
                      setNotice("Queued messages cancelled.");
                      await load();
                    })
                  }
                >
                  Cancel queued messages
                </Button>
              )}
            </div>
          );
        })}
      </section>

      <section className="rounded-xl border bg-white p-5">
        <h2 className="font-semibold text-[#0F1B2D]">Recent deliveries</h2>
        {recent.length === 0 && <p className="mt-2 text-sm text-gray-500">No recorded messages.</p>}
        {recent.map((row) => (
          <p key={row.id} className="border-t py-2 text-sm text-gray-700">
            {row.templateName || "WhatsApp"} · <span className="font-medium">{row.status}</span> ·{" "}
            {new Date(row.createdAt).toLocaleString()}
            {row.error ? ` · ${row.error}` : ""}
          </p>
        ))}
      </section>
    </main>
  );
}
