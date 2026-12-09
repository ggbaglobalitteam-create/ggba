"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Copy,
  Edit3,
  FileText,
  History,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/portal/Button";
import { Card } from "@/components/portal/Card";
import { renderWhatsAppTemplatePreview } from "@/lib/whatsapp/templates";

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
  provider?: "meta" | "dry_run";
  metaConfigured: boolean;
  apiVersion?: string;
  supportDisplay?: string;
  webhookVerifyTokenSet?: boolean;
  variables: string[];
  systemEvents: { key: string; label: string }[];
};

type Campaign = {
  id: string;
  templateName: string;
  status: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  targetAudience: string;
  createdAt: string;
};

type CampaignCount = { bulkLogId: string | null; status: string; _count: { _all: number } };

type Delivery = {
  id: string;
  recipientPhone?: string;
  direction?: string;
  status: string;
  templateName: string | null;
  messageBody?: string | null;
  createdAt: string;
  error?: string | null;
};

type Preview = { eligible: number; excluded: number };
type TabType = "compose" | "templates" | "history";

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
    cache: "no-store",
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
    case "SENT":
    case "DELIVERED":
    case "ACCEPTED":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "READ":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "PENDING":
    case "IN_APPEAL":
    case "DRY_RUN":
    case "PARTIAL":
    case "QUEUED":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "RECEIVED":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "REJECTED":
    case "DISABLED":
    case "FAILED":
    case "OPT_OUT":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

function StatusBadge({ status }: { status: string | null }) {
  const normalized = (status || "DRAFT").toUpperCase();
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle(status)}`}
    >
      {["APPROVED", "SENT", "DELIVERED", "READ"].includes(normalized) ? (
        <CheckCircle2 size={12} />
      ) : (
        <Clock3 size={12} />
      )}
      {normalized}
    </span>
  );
}

function placeholders(body: string) {
  return Array.from(
    new Set(Array.from(body.matchAll(/\{\{\s*(\d+)\s*\}\}/g), (match) => Number(match[1])))
  ).sort((a, b) => a - b);
}

export default function AdminWhatsAppPage() {
  const [activeTab, setActiveTab] = useState<TabType>("compose");
  const [templates, setTemplates] = useState<WhatsAppTemplateRecord[]>([]);
  const [config, setConfig] = useState<Config>();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [counts, setCounts] = useState<CampaignCount[]>([]);
  const [recent, setRecent] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Template modal/form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TemplateForm>(EMPTY_FORM);

  // Composer / Campaign state
  const [templateId, setTemplateId] = useState("");
  const [paramValues, setParamValues] = useState<string[]>([]);
  const [testPhone, setTestPhone] = useState("");
  const [audience, setAudience] = useState("APPROVED_AGENTS");
  const [customPhones, setCustomPhones] = useState("");
  const [respectConsent, setRespectConsent] = useState(false);
  const [dispatchMode, setDispatchMode] = useState<"immediate" | "queue">("immediate");
  const [preview, setPreview] = useState<Preview>();
  const [campaignId, setCampaignId] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("/api/webhooks/whatsapp");

  useEffect(() => {
    setWebhookUrl(`${window.location.origin}/api/webhooks/whatsapp`);
  }, []);

  const applySelectedTemplate = useCallback((tpl: WhatsAppTemplateRecord) => {
    setTemplateId(tpl.id);
    setPreview(undefined);
    const placeholderCount = Math.max(
      tpl.variables?.length || 0,
      placeholders(tpl.body).length
    );
    const defaults: string[] = [];
    for (let i = 0; i < placeholderCount; i++) {
      const varName = tpl.variables?.[i] || "";
      if (varName === "firstName" || varName.toLowerCase().includes("name")) {
        defaults.push("{{firstName}}");
      } else if (varName === "portalUrl" || varName.toLowerCase().includes("url")) {
        defaults.push("{{portalUrl}}");
      } else {
        defaults.push("");
      }
    }
    setParamValues(defaults);
    setRespectConsent(tpl.category === "MARKETING");
  }, []);

  const load = useCallback(async () => {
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

      if (templateData.templates.length > 0 && !templateId) {
        const preferred =
          templateData.templates.find(
            (t) => t.approvalStatus === "APPROVED" && t.metaTemplateName === "hello_world"
          ) ??
          templateData.templates.find((t) => t.approvalStatus === "APPROVED") ??
          templateData.templates[0];
        applySelectedTemplate(preferred);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not load WhatsApp data.");
    } finally {
      setLoading(false);
    }
  }, [applySelectedTemplate, templateId]);

  useEffect(() => {
    void load();
  }, [load]);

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

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === templateId),
    [templates, templateId]
  );

  const renderedBubblePreview = useMemo(() => {
    if (!selectedTemplate) return "";
    const sampleResolved = paramValues.map((v, idx) => {
      const key = selectedTemplate.variables?.[idx] || "";
      const val = v
        .replace(/\{\{\s*firstName\s*\}\}/gi, "Rahul")
        .replace(/\{\{\s*name\s*\}\}/gi, "Rahul Sharma")
        .replace(/\{\{\s*portalUrl\s*\}\}/gi, "https://portal.ggbaglobal.com/portal");
      if (val.trim()) return val;
      if (key === "firstName") return "Rahul";
      if (key === "portalUrl") return "https://portal.ggbaglobal.com/portal";
      return `{{${idx + 1}}}`;
    });
    return renderWhatsAppTemplatePreview(selectedTemplate.body, sampleResolved);
  }, [paramValues, selectedTemplate]);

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

  function templatePayload() {
    return {
      name: form.name.trim(),
      metaTemplateName: form.metaTemplateName.trim() || slugify(form.name),
      language: form.language.trim(),
      category: form.category,
      headerText: form.headerText.trim() || null,
      footerText: form.footerText.trim() || null,
      body: form.body,
      variables: form.variables
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
      isSystem: form.isSystem,
    };
  }

  function persistTemplate(submit: boolean) {
    return run(async () => {
      const body = templatePayload();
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
      setNotice(`Template "${template.metaTemplateName}" submitted to Meta for review.`);
      await load();
    });
  }

  function syncTemplate(template: WhatsAppTemplateRecord) {
    return run(async () => {
      await request(`/api/admin/whatsapp/templates/${template.id}`, "POST", { action: "sync" });
      setNotice(`Template "${template.metaTemplateName}" status refreshed from Meta.`);
      await load();
    });
  }

  function syncAllFromMeta() {
    return run(async () => {
      const res = await request<{ syncedCount: number; createdCount: number; updatedCount: number }>(
        "/api/admin/whatsapp/templates",
        "POST",
        { action: "sync_all" }
      );
      setNotice(
        `Synced ${res.syncedCount} Meta template(s) (${res.createdCount} added, ${res.updatedCount} updated).`
      );
      await load();
    });
  }

  function seedDefaultTemplates() {
    return run(async () => {
      const res = await request<{ createdCount: number }>("/api/admin/whatsapp/templates", "POST", {
        action: "seed_defaults",
      });
      setNotice(
        res.createdCount > 0
          ? `Added ${res.createdCount} default GGBA template draft(s). Submit them to Meta when ready.`
          : "All default GGBA templates are already present."
      );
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
      if (templateId === template.id) setTemplateId("");
      await load();
    });
  }

  function sendTestMessage() {
    return run(async () => {
      const res = await request<{ message: string }>("/api/admin/whatsapp", "POST", {
        action: "test",
        templateId,
        testPhone,
        paramValues,
      });
      setNotice(res.message);
      await load();
    });
  }

  function handleSendCampaign() {
    return run(async () => {
      const id = campaignId || crypto.randomUUID();
      if (dispatchMode === "queue") {
        await request("/api/admin/whatsapp", "POST", {
          action: "send",
          id,
          templateId,
          audience,
          customPhones,
          respectConsent,
          dispatchMode: "queue",
          paramValues,
        });
        setPreview(undefined);
        setCampaignId("");
        setNotice("Campaign queued for cron batch dispatch.");
        await load();
        return;
      }

      const res = await request<{
        recipientCount: number;
        sentCount: number;
        skippedNotAllowedCount: number;
        failedCount: number;
        status: string;
        errors?: Array<{ phone: string; error: string }>;
      }>("/api/admin/whatsapp", "POST", {
        action: "send",
        id,
        templateId,
        audience,
        customPhones,
        respectConsent,
        dispatchMode: "immediate",
        paramValues,
      });
      setPreview(undefined);
      setCampaignId("");

      const skippedNote =
        res.skippedNotAllowedCount > 0
          ? ` ${res.skippedNotAllowedCount} skipped (not in Meta sandbox allow-list).`
          : "";
      const errNote =
        res.failedCount > 0 && res.errors?.[0]
          ? ` First error (${res.errors[0].phone}): ${res.errors[0].error}`
          : "";
      setNotice(
        `Processed ${res.recipientCount} recipient(s): ${res.sentCount} ${
          res.status === "DRY_RUN" ? "simulated (Dry-Run)" : "sent"
        }, ${res.failedCount} failed.${skippedNote}${errNote}`
      );
      await load();
    });
  }

  const detected = placeholders(form.body);

  return (
    <main className="space-y-6 p-4 sm:p-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl sm:text-3xl font-bold text-[#0F1B2D] tracking-tight">
            <MessageSquare className="h-7 w-7 text-[#25D366]" /> WhatsApp communications
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-500">
            Manage Meta WhatsApp templates, send instant tests, dispatch consent-based or urgent campaigns, and track delivery &amp; opt-out webhooks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void syncAllFromMeta()}
            disabled={busy || !config?.metaConfigured}
            className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
          >
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> Sync from Meta
          </Button>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </div>

      {/* Unified Status Banner */}
      <Card className="p-4 border border-gray-200 bg-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold ${
                config?.metaConfigured
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-200 bg-amber-50 text-amber-700"
              }`}
            >
              <ShieldCheck size={13} />
              Meta {config?.metaConfigured ? `Configured (${config.apiVersion || "v25.0"})` : "Not configured"}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold ${
                config?.sendingEnabled
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {config?.sendingEnabled ? "LIVE SENDING" : "DRY-RUN / SIMULATION"}
            </span>
            <span className="text-gray-500">
              Support Popup:{" "}
              <strong className="text-gray-800">{config?.supportDisplay || "Not configured in .env"}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs">
            <span className="text-gray-500 font-medium">Webhook:</span>
            <code className="text-gray-800 font-mono truncate max-w-[240px]">{webhookUrl}</code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(webhookUrl);
                setNotice("Webhook URL copied to clipboard.");
              }}
              className="p-1 text-gray-500 hover:text-gray-900"
              title="Copy webhook URL"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {!config?.metaConfigured && (
          <p className="mt-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            You can create drafts and test in simulation mode now. To connect live Meta Cloud API, set{" "}
            <code>WHATSAPP_API_VERSION</code>, <code>WHATSAPP_PHONE_NUMBER_ID</code>,{" "}
            <code>WHATSAPP_BUSINESS_ACCOUNT_ID</code>, and <code>WHATSAPP_ACCESS_TOKEN</code> in <code>.env</code>.
          </p>
        )}
      </Card>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex gap-2 border-b border-gray-200">
        <button
          type="button"
          onClick={() => setActiveTab("compose")}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
            activeTab === "compose"
              ? "border-[#0F1B2D] text-[#0F1B2D]"
              : "border-transparent text-gray-500 hover:text-gray-800"
          }`}
        >
          <Send className="w-4 h-4" /> Send &amp; Campaigns
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("templates")}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
            activeTab === "templates"
              ? "border-[#0F1B2D] text-[#0F1B2D]"
              : "border-transparent text-gray-500 hover:text-gray-800"
          }`}
        >
          <FileText className="w-4 h-4" /> Templates ({templates.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
            activeTab === "history"
              ? "border-[#0F1B2D] text-[#0F1B2D]"
              : "border-transparent text-gray-500 hover:text-gray-800"
          }`}
        >
          <History className="w-4 h-4" /> Campaigns &amp; Logs
        </button>
      </div>

      {/* TAB 1: SEND TEST & BULK CAMPAIGNS */}
      {activeTab === "compose" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 p-5 sm:p-6 border border-gray-200 space-y-5">
            <div>
              <h2 className="text-base font-bold text-[#0F1B2D]">Send Test or Bulk Campaign</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Live Meta Cloud API requires an <strong>APPROVED</strong> template. Sandbox numbers outside your allow-list are safely skipped without blocking.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-sm font-medium text-gray-700">
                Template
                <select
                  value={templateId}
                  onChange={(e) => {
                    const found = templates.find((t) => t.id === e.target.value);
                    if (found) applySelectedTemplate(found);
                    else setTemplateId("");
                  }}
                  className="form-control form-select mt-1"
                >
                  <option value="">Choose template</option>
                  {templates.map((item) => (
                    <option key={item.id} value={item.id}>
                      [{item.approvalStatus || "DRAFT"}] {item.name} · {item.language}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-medium text-gray-700">
                Audience
                <select
                  value={audience}
                  onChange={(e) => {
                    setAudience(e.target.value);
                    setPreview(undefined);
                  }}
                  className="form-control form-select mt-1"
                >
                  <option value="APPROVED_AGENTS">Approved agents</option>
                  <option value="ALL_AGENTS">All agents</option>
                  <option value="ALL_APPLICANTS">All applicants</option>
                  <option value="ALL_USERS">All portal users (Agents + Applicants)</option>
                  <option value="CUSTOM">Custom phone numbers</option>
                </select>
              </label>
            </div>

            {audience === "CUSTOM" && (
              <label className="block text-sm font-medium text-gray-700">
                Custom Phone Numbers (with country code, comma or newline separated)
                <textarea
                  rows={3}
                  value={customPhones}
                  onChange={(e) => {
                    setCustomPhones(e.target.value);
                    setPreview(undefined);
                  }}
                  placeholder="+15550001234, +919876543210"
                  className="form-control form-textarea mt-1"
                />
              </label>
            )}

            {/* Dynamic Template Parameters */}
            {selectedTemplate && (
              <div className="space-y-2.5 rounded-xl bg-gray-50 p-4 border border-gray-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Template Variables ({paramValues.length})
                  </span>
                  <span className="text-[11px] text-gray-500">
                    Tokens: <code>{"{{firstName}}"}</code>, <code>{"{{portalUrl}}"}</code>
                  </span>
                </div>
                {paramValues.length === 0 ? (
                  <p className="text-xs text-gray-500">
                    Static template (no variables required).
                  </p>
                ) : (
                  <div className="space-y-2">
                    {paramValues.map((val, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="w-12 text-xs font-mono font-bold text-gray-500">
                          {`{{${idx + 1}}}`}
                        </span>
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => {
                            const next = [...paramValues];
                            next[idx] = e.target.value;
                            setParamValues(next);
                          }}
                          placeholder={selectedTemplate.variables?.[idx] || `Parameter ${idx + 1}`}
                          className="form-control flex-1"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Campaign Controls */}
            {audience !== "CUSTOM" && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-200 px-4 py-3 bg-white">
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    className="form-checkbox"
                    checked={respectConsent}
                    onChange={(e) => {
                      setRespectConsent(e.target.checked);
                      setPreview(undefined);
                    }}
                  />
                  Require user WhatsApp opt-in consent ({selectedTemplate?.category || "UTILITY"})
                </label>

                <label className="flex items-center gap-2 text-xs font-medium text-gray-600">
                  Dispatch:
                  <select
                    value={dispatchMode}
                    onChange={(e) => setDispatchMode(e.target.value as "immediate" | "queue")}
                    className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="immediate">Send immediately</option>
                    <option value="queue">Queue for cron batch</option>
                  </select>
                </label>
              </div>
            )}

            {/* Actions: Quick Test vs Bulk Send */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-3 border-t border-gray-100">
              <div className="flex items-end gap-2">
                <label className="block text-xs font-semibold text-gray-600">
                  Quick Test Number
                  <input
                    type="tel"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    placeholder="+15550001234"
                    className="form-control mt-1 w-48"
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !templateId || !testPhone.trim()}
                  onClick={() => void sendTestMessage()}
                >
                  Send Test
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !templateId}
                  onClick={() =>
                    void run(async () => {
                      const id = crypto.randomUUID();
                      setCampaignId(id);
                      setPreview(
                        await request<Preview>("/api/admin/whatsapp", "POST", {
                          action: "preview",
                          id,
                          templateId,
                          audience,
                          customPhones,
                          respectConsent,
                        })
                      );
                    })
                  }
                >
                  Preview Audience
                </Button>
                <Button
                  type="button"
                  disabled={busy || !templateId}
                  onClick={() => void handleSendCampaign()}
                  className="bg-[#25D366] hover:bg-[#1ebe5d] text-white border-none"
                >
                  <Send className="mr-1.5 h-4 w-4" />
                  {dispatchMode === "queue" ? "Queue Campaign" : "Send Bulk WhatsApp"}
                </Button>
              </div>
            </div>

            {preview && (
              <p role="status" className="text-sm text-gray-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                Audience preview: <strong>{preview.eligible} eligible</strong> · {preview.excluded} excluded. Meta charges may apply for live sends.
              </p>
            )}
          </Card>

          {/* Live WhatsApp Bubble Preview */}
          <Card className="p-5 border border-gray-200 flex flex-col">
            <h3 className="text-sm font-bold text-[#0F1B2D] mb-3">WhatsApp Message Preview</h3>
            <div
              className="flex-1 rounded-2xl border border-gray-200 overflow-hidden flex flex-col min-h-[290px]"
              style={{ backgroundColor: "#EFEAE2" }}
            >
              <div className="bg-[#075E54] text-white px-4 py-3 flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-full bg-[#C6A96A] text-[#0F1B2D] font-bold text-xs flex items-center justify-center">
                  GG
                </div>
                <div>
                  <div className="text-xs font-bold">GGBA Global</div>
                  <div className="text-[10px] text-emerald-100">WhatsApp Business</div>
                </div>
              </div>
              <div className="p-4 flex-1">
                {selectedTemplate ? (
                  <div className="rounded-xl rounded-tl-sm bg-white p-3.5 shadow-sm border border-black/5 text-xs leading-relaxed text-gray-800 space-y-1.5">
                    {selectedTemplate.headerText && (
                      <p className="font-bold text-[#0F1B2D]">{selectedTemplate.headerText}</p>
                    )}
                    <p className="whitespace-pre-line">{renderedBubblePreview}</p>
                    {selectedTemplate.footerText && (
                      <p className="text-[10px] text-gray-400 pt-1">{selectedTemplate.footerText}</p>
                    )}
                    <div className="pt-1 flex items-center justify-between text-[10px] text-gray-400">
                      <span>{selectedTemplate.metaTemplateName}</span>
                      <span>{selectedTemplate.approvalStatus || "DRAFT"}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">Select a template to preview.</p>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: TEMPLATES MANAGEMENT */}
      {activeTab === "templates" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#0F1B2D]">Templates</h2>
              <p className="text-xs text-gray-500">
                Create templates with optional header/footer, submit to Meta for approval, and sync statuses.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => void seedDefaultTemplates()} disabled={busy}>
                <Sparkles className="mr-1.5 h-4 w-4 text-[#C6A96A]" /> Load GGBA Defaults
              </Button>
              <Button size="sm" onClick={openCreate}>
                <Plus className="mr-1.5 h-4 w-4" /> New template
              </Button>
            </div>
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
                    Use <code>{"{{1}}"}</code>, <code>{"{{2}}"}</code>… in the body (never at the very start or end) and map them below in order.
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
                </label>

                <label className="block text-sm font-medium text-gray-700">
                  Language
                  <input
                    value={form.language}
                    onChange={(event) => setForm({ ...form, language: event.target.value })}
                    className="form-control mt-1"
                    placeholder="en or en_US"
                    disabled={locked}
                    required
                  />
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
                    className="form-control form-textarea mt-1 min-h-[120px]"
                    placeholder="Hello {{1}}, your GGBA Global update is ready at {{2}} — GGBA Team."
                    maxLength={1024}
                    disabled={locked}
                    required
                  />
                  <span className="mt-1 block text-[11px] font-normal text-gray-400">
                    Detected placeholders:{" "}
                    {detected.length > 0 ? detected.map((number) => `{{${number}}}`).join(", ") : "none"}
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
                    Automated system variables: {(config?.variables ?? ["firstName", "portalUrl"]).join(", ")}.
                  </span>
                </label>

                <label className="flex items-center gap-2 text-sm text-gray-700 md:col-span-2">
                  <input
                    type="checkbox"
                    className="form-checkbox"
                    checked={form.isSystem}
                    onChange={(event) => toggleSystem(event.target.checked)}
                  />
                  Use for automated portal events (name must be a system event key)
                </label>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <Button type="submit" disabled={busy}>
                  Save draft
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy || !config?.metaConfigured || locked}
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
                Create a draft, load GGBA defaults, or click Sync from Meta above.
              </p>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {templates.map((template) => {
              const canSubmit = ["DRAFT", "REJECTED", ""].includes(
                (template.approvalStatus ?? "").toUpperCase()
              );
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
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                      {template.category}
                    </span>
                    {template.isSystem && (
                      <span className="rounded-full bg-[#C6A96A]/15 px-2 py-0.5 font-medium text-[#8a6f32]">
                        System Event
                      </span>
                    )}
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                      {template.variables.length} var{template.variables.length === 1 ? "" : "s"}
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
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        applySelectedTemplate(template);
                        setActiveTab("compose");
                      }}
                    >
                      Use
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openEdit(template)}>
                      <Edit3 className="mr-1 h-3.5 w-3.5" /> Edit
                    </Button>
                    {canSubmit && (
                      <Button
                        size="sm"
                        disabled={busy || !config?.metaConfigured}
                        onClick={() => void submitTemplate(template)}
                      >
                        <Send className="mr-1 h-3.5 w-3.5" /> Submit
                      </Button>
                    )}
                    {(template.metaTemplateId || !canSubmit) && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy || !config?.metaConfigured}
                        onClick={() => void syncTemplate(template)}
                      >
                        <RefreshCw className="mr-1 h-3.5 w-3.5" /> Sync
                      </Button>
                    )}
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => void deleteTemplate(template)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: CAMPAIGNS & DELIVERY / INBOUND LOGS */}
      {activeTab === "history" && (
        <div className="space-y-6">
          <Card className="p-5 border border-gray-200 bg-white space-y-3">
            <h2 className="font-semibold text-[#0F1B2D]">Campaign history</h2>
            {campaigns.length === 0 && <p className="text-sm text-gray-500">No campaigns yet.</p>}
            {campaigns.map((campaign) => {
              const campaignCounts = counts.filter((count) => count.bulkLogId === campaign.id);
              return (
                <div key={campaign.id} className="border-t pt-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm text-gray-800">
                      <span className="font-mono text-xs">{campaign.templateName}</span> · {campaign.targetAudience} ·{" "}
                      {campaign.recipientCount} recipients ·{" "}
                      <StatusBadge status={campaign.status} />
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {campaignCounts.map((count) => `${count.status}: ${count._count._all}`).join(" · ") ||
                        `Sent: ${campaign.sentCount}, Failed: ${campaign.failedCount}`}
                    </p>
                  </div>
                  {campaignCounts.some((count) => count.status === "QUEUED") && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await request("/api/admin/whatsapp", "PATCH", { id: campaign.id });
                          setNotice("Queued messages cancelled.");
                          await load();
                        })
                      }
                    >
                      Cancel queued
                    </Button>
                  )}
                </div>
              );
            })}
          </Card>

          <Card className="p-5 border border-gray-200 bg-white">
            <h2 className="font-semibold text-[#0F1B2D] mb-3">Recent deliveries &amp; inbound replies</h2>
            {recent.length === 0 ? (
              <p className="text-sm text-gray-500">No recorded messages yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-200 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="py-2 pr-4">Time</th>
                      <th className="py-2 pr-4">Direction</th>
                      <th className="py-2 pr-4">Phone</th>
                      <th className="py-2 pr-4">Template / Message</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {recent.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-4 text-xs text-gray-500 whitespace-nowrap">
                          {new Date(row.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-4 text-xs font-semibold">{row.direction || "OUTBOUND"}</td>
                        <td className="py-2.5 pr-4 font-mono text-xs">
                          {row.recipientPhone ? `+${row.recipientPhone}` : "-"}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-gray-700 max-w-md truncate">
                          {row.messageBody || row.templateName || "-"}
                          {row.error && <span className="block text-[11px] text-rose-600">{row.error}</span>}
                        </td>
                        <td className="py-2.5">
                          <StatusBadge status={row.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </main>
  );
}
