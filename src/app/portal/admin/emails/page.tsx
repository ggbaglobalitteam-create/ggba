"use client";

import React, { useEffect, useMemo, useState, useRef } from "react";
import {
  Mail,
  Send,
  FileText,
  History,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  Eye,
  RefreshCw,
  Search,
  ChevronRight,
  Edit,
} from "lucide-react";
import { Card } from "@/components/portal/Card";
import { Button } from "@/components/portal/Button";

interface EmailTemplate {
  id: string;
  name: string;
  category: "ANNOUNCEMENT" | "REMINDER" | "MARKETING" | "SYSTEM" | "GENERAL";
  subject: string;
  body: string;
  isSystem: boolean;
  actionText?: string;
  actionUrl?: string;
  createdAt?: string;
}

interface BroadcastLog {
  id: string;
  subject: string;
  targetAudience: string;
  recipientCount: number;
  sentCount: number;
  status: string;
  sentByEmail?: string;
  createdAt: string;
}

type TabType = "compose" | "templates" | "history";
type AudienceType = "ALL_USERS" | "ALL_AGENTS" | "APPROVED_AGENTS" | "ALL_APPLICANTS" | "CUSTOM";

const CATEGORY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  ANNOUNCEMENT: { bg: "bg-blue-50", text: "text-blue-800", border: "border-blue-200" },
  REMINDER: { bg: "bg-amber-50", text: "text-amber-800", border: "border-amber-200" },
  MARKETING: { bg: "bg-emerald-50", text: "text-emerald-800", border: "border-emerald-200" },
  SYSTEM: { bg: "bg-purple-50", text: "text-purple-800", border: "border-purple-200" },
  GENERAL: { bg: "bg-slate-100", text: "text-slate-800", border: "border-slate-300" },
};

export default function AdminEmailBroadcastPage() {
  const [activeTab, setActiveTab] = useState<TabType>("compose");

  // Templates & Logs
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [logs, setLogs] = useState<BroadcastLog[]>([]);
  const [, setIsLoadingTemplates] = useState(true);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);

  // Composer State
  const [audience, setAudience] = useState<AudienceType>("ALL_AGENTS");
  const [customEmails, setCustomEmails] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [actionText, setActionText] = useState("");
  const [actionUrl, setActionUrl] = useState("");

  // Sending State
  const [isSending, setIsSending] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Modals & Popups
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [newTemplateCategory, setNewTemplateCategory] = useState<"ANNOUNCEMENT" | "REMINDER" | "MARKETING" | "SYSTEM" | "GENERAL">("GENERAL");
  const [newTemplateSubject, setNewTemplateSubject] = useState("");
  const [newTemplateBody, setNewTemplateBody] = useState("");
  const [isSavingNew, setIsSavingNew] = useState(false);
  const [previewModalTemplate, setPreviewModalTemplate] = useState<EmailTemplate | null>(null);

  // Edit Template Modal State
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplate | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState<"ANNOUNCEMENT" | "REMINDER" | "MARKETING" | "SYSTEM" | "GENERAL">("GENERAL");
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Template Library Filter
  const [templateSearch, setTemplateSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Load Templates
  const loadTemplates = async () => {
    setIsLoadingTemplates(true);
    try {
      const res = await fetch("/api/admin/email-templates");
      if (res.ok) {
        const data = await res.json();
        setTemplates(data.templates || []);
      }
    } catch (e) {
      console.error("Failed to load templates:", e);
    } finally {
      setIsLoadingTemplates(false);
    }
  };

  // Load History
  const loadLogs = async () => {
    setIsLoadingLogs(true);
    try {
      const res = await fetch("/api/admin/bulk-email/history");
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } catch (e) {
      console.error("Failed to load broadcast history:", e);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  useEffect(() => {
    if (activeTab === "history") {
      loadLogs();
    }
  }, [activeTab]);

  // Set default initial template once templates load
  useEffect(() => {
    if (templates.length > 0 && !subject && !body) {
      applyTemplate(templates[0]);
    }
  }, [templates]);

  const applyTemplate = (tpl: EmailTemplate) => {
    setSelectedTemplateId(tpl.id);
    setSubject(tpl.subject);
    setBody(tpl.body);
    setActionText(tpl.actionText || "");
    setActionUrl(tpl.actionUrl || "");
    setFeedback(null);
  };

  const handleTemplateSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const tplId = e.target.value;
    const found = templates.find((t) => t.id === tplId);
    if (found) {
      applyTemplate(found);
    }
  };

  const insertPlaceholder = (tag: string) => {
    const textarea = bodyTextareaRef.current;
    if (!textarea) {
      setBody((prev) => prev + " " + tag);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const newText = body.substring(0, start) + tag + body.substring(end);
    setBody(newText);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + tag.length, start + tag.length);
    }, 0);
  };

  // Send Test Email
  const handleSendTest = async () => {
    if (!subject.trim() || !body.trim()) {
      setFeedback({ type: "error", message: "Please enter a subject and body before sending a test." });
      return;
    }

    setIsSendingTest(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/bulk-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audience: audience || "ALL_USERS",
          customEmails: customEmails || "",
          isTest: true,
          subject,
          body,
          actionText: actionText.trim() || undefined,
          actionUrl: actionUrl.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to dispatch test email");
      }

      setFeedback({
        type: "success",
        message: data.message || "Test email dispatched successfully to admin inbox!",
      });
    } catch (err: unknown) {
      setFeedback({ type: "error", message: err instanceof Error ? err.message : "Failed to send test email" });
    } finally {
      setIsSendingTest(false);
    }
  };

  // Send Bulk Email
  const handleSendBulk = async () => {
    setShowConfirmModal(false);
    setIsSending(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/bulk-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audience,
          customEmails: customEmails || "",
          subject,
          body,
          actionText: actionText.trim() || undefined,
          actionUrl: actionUrl.trim() || undefined,
          isTest: false,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to execute broadcast");
      }

      setFeedback({
        type: "success",
        message: data.message || `Broadcast completed successfully! Sent ${data.sentCount} emails.`,
      });
      loadLogs();
    } catch (err: unknown) {
      setFeedback({ type: "error", message: err instanceof Error ? err.message : "Failed to send bulk broadcast" });
    } finally {
      setIsSending(false);
    }
  };

  // Save Current as New Template
  const handleSaveAsTemplate = async () => {
    if (!newTemplateName.trim() || !newTemplateSubject.trim() || !newTemplateBody.trim()) return;
    setIsSavingNew(true);

    try {
      const res = await fetch("/api/admin/email-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newTemplateName.trim(),
          category: newTemplateCategory,
          subject: newTemplateSubject.trim(),
          body: newTemplateBody.trim(),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setShowSaveTemplateModal(false);
        setNewTemplateName("");
        setNewTemplateSubject("");
        setNewTemplateBody("");
        await loadTemplates();
        if (data.template) {
          setSelectedTemplateId(data.template.id);
        }
        setFeedback({ type: "success", message: "Template saved successfully to your library!" });
      }
    } catch (err) {
      console.error("Save template error:", err);
    } finally {
      setIsSavingNew(false);
    }
  };

  // Delete Template from DB
  const handleDeleteTemplate = async (id: string) => {
    if (!confirm("Are you sure you want to delete this template from the database?")) return;

    try {
      const res = await fetch(`/api/admin/email-templates/${id}`, { method: "DELETE" });
      if (res.ok) {
        await loadTemplates();
        setFeedback({ type: "success", message: "Template deleted successfully" });
      }
    } catch (err) {
      console.error("Delete template error:", err);
    }
  };

  // Open Edit Template Modal
  const openEditModal = (tpl: EmailTemplate) => {
    setEditingTemplate(tpl);
    setEditName(tpl.name);
    setEditCategory(tpl.category);
    setEditSubject(tpl.subject);
    setEditBody(tpl.body);
  };

  // Save Edited Template
  const handleSaveEditedTemplate = async () => {
    if (!editingTemplate || !editName.trim() || !editSubject.trim() || !editBody.trim()) return;
    setIsSavingEdit(true);

    try {
      const res = await fetch(`/api/admin/email-templates/${editingTemplate.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          category: editCategory,
          subject: editSubject.trim(),
          body: editBody.trim(),
        }),
      });

      if (res.ok) {
        setEditingTemplate(null);
        await loadTemplates();
        setFeedback({ type: "success", message: "Template updated successfully in database!" });
      } else {
        const err = await res.json().catch(() => null);
        setFeedback({ type: "error", message: err?.error || "Failed to update template" });
      }
    } catch (err) {
      console.error("Save edited template error:", err);
    } finally {
      setIsSavingEdit(false);
    }
  };


  // Mock Render for Live Preview
  const previewData = {
    name: "Rahul Sharma",
    firstName: "Rahul",
    companyName: "Apex Global Immigration",
    portalUrl: "https://portal.ggbaglobal.com",
    email: "rahul.sharma@example.com",
    year: String(new Date().getFullYear()),
  };

  const renderedPreviewSubject = useMemo(() => {
    return (subject || "[Enter Subject Line]").replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => (previewData as Record<string, string>)[k] || "");
  }, [subject]);

  const renderedPreviewBody = useMemo(() => {
    const raw = (body || "Type your message on the left or pick a template to preview the email.").replace(
      /\{\{\s*(\w+)\s*\}\}/g,
      (_, k) => (previewData as Record<string, string>)[k] || ""
    );
    return raw;
  }, [body]);

  // Filtered Templates for Library Tab
  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      const matchesCategory = categoryFilter === "ALL" || t.category === categoryFilter;
      const matchesSearch =
        t.name.toLowerCase().includes(templateSearch.toLowerCase()) ||
        t.subject.toLowerCase().includes(templateSearch.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [templates, categoryFilter, templateSearch]);

  const audienceLabel = {
    ALL_USERS: "All Platform Users (Agents & Applicants - Excl. Admins)",
    ALL_AGENTS: "All Registered Agents",
    APPROVED_AGENTS: "Approved Agents Only",
    ALL_APPLICANTS: "All Applicants",
    CUSTOM: "Custom Email List",
  }[audience];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F1B2D] flex items-center gap-2.5">
            <Mail className="w-7 h-7 text-[#C6A96A]" />
            Email Broadcast & Templates
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Dispatch announcements, manage reusable templates, and track delivery logs across agents and applicants.
          </p>
        </div>

        {/* Global Local Safety Badge */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>Local Email Safety Guard Active</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-2">
        <button
          onClick={() => setActiveTab("compose")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === "compose"
              ? "border-[#0F1B2D] text-[#0F1B2D]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Send className="w-4 h-4" />
          Compose & Broadcast
        </button>

        <button
          onClick={() => setActiveTab("templates")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === "templates"
              ? "border-[#0F1B2D] text-[#0F1B2D]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <FileText className="w-4 h-4" />
          Template Library
          <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-700 font-bold">
            {templates.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("history")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === "history"
              ? "border-[#0F1B2D] text-[#0F1B2D]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <History className="w-4 h-4" />
          Broadcast History
        </button>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`p-4 rounded-lg flex items-start gap-3 border ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          )}
          <div className="flex-1 text-sm font-medium">{feedback.message}</div>
          <button onClick={() => setFeedback(null)} className="text-xs text-slate-400 hover:text-slate-600">
            Dismiss
          </button>
        </div>
      )}

      {/* ================= TAB 1: COMPOSE & BROADCAST ================= */}
      {activeTab === "compose" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Composer Controls */}
          <div className="lg:col-span-7 space-y-5">
            <Card className="p-6 space-y-5 border-slate-200 shadow-sm">
              {/* Audience & Template Quick Select */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Target Audience */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Target Audience
                  </label>
                  <select
                    value={audience}
                    onChange={(e) => setAudience(e.target.value as AudienceType)}
                    className="w-full text-sm border-slate-300 rounded-md shadow-sm focus:border-[#0F1B2D] focus:ring-[#0F1B2D] bg-white py-2"
                  >
                    <option value="ALL_USERS">🌐 All Platform Users (Agents & Applicants - Excl. Admins)</option>
                    <option value="ALL_AGENTS">👥 All Registered Agents</option>
                    <option value="APPROVED_AGENTS">⭐ Approved Agents Only</option>
                    <option value="ALL_APPLICANTS">👤 All Applicants</option>
                    <option value="CUSTOM">✍️ Custom Email Addresses</option>
                  </select>
                </div>

                {/* Template Selector */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Load Template
                  </label>
                  <select
                    value={selectedTemplateId}
                    onChange={handleTemplateSelectChange}
                    className="w-full text-sm border-slate-300 rounded-md shadow-sm focus:border-[#0F1B2D] focus:ring-[#0F1B2D] bg-white py-2"
                  >
                    <option value="" disabled>
                      Choose a template...
                    </option>
                    <optgroup label="Default System Templates">
                      {templates
                        .filter((t) => t.isSystem)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                    </optgroup>
                    {templates.filter((t) => !t.isSystem).length > 0 && (
                      <optgroup label="Custom Saved Templates">
                        {templates
                          .filter((t) => !t.isSystem)
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              {/* Custom Email List Field (Conditional) */}
              {audience === "CUSTOM" && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Enter Recipient Emails (comma, space, or newline separated)
                  </label>
                  <textarea
                    rows={2}
                    value={customEmails}
                    onChange={(e) => setCustomEmails(e.target.value)}
                    placeholder="agent1@agency.com, agent2@partner.com, client@domain.com"
                    className="w-full text-sm border-slate-300 rounded-md font-mono focus:border-[#0F1B2D] focus:ring-[#0F1B2D]"
                  />
                </div>
              )}

              {/* Subject Line */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Subject Line
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. [GGBA Global] Important Operational & Policy Update"
                  className="w-full text-sm border-slate-300 rounded-md shadow-sm font-medium focus:border-[#0F1B2D] focus:ring-[#0F1B2D] px-3 py-2"
                />
              </div>

              {/* Dynamic Placeholders Toolbar */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Dynamic Placeholders (Click to insert)
                  </label>
                  <span className="text-[11px] text-slate-400">Replaced automatically per recipient</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { tag: "{{name}}", label: "Full Name" },
                    { tag: "{{firstName}}", label: "First Name" },
                    { tag: "{{companyName}}", label: "Agency Name" },
                    { tag: "{{email}}", label: "Recipient Email" },
                    { tag: "{{portalUrl}}", label: "Portal URL" },
                  ].map((p) => (
                    <button
                      key={p.tag}
                      type="button"
                      onClick={() => insertPlaceholder(p.tag)}
                      className="px-2.5 py-1 text-xs font-mono font-medium rounded border border-slate-200 bg-slate-50 hover:bg-[#0F1B2D] hover:text-white hover:border-[#0F1B2D] transition-colors"
                      title={`Click to insert ${p.label}`}
                    >
                      {p.tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* Body Content */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Email Message Body
                </label>
                <textarea
                  ref={bodyTextareaRef}
                  rows={11}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Dear {{name}}, ..."
                  className="w-full text-sm border-slate-300 rounded-md shadow-sm focus:border-[#0F1B2D] focus:ring-[#0F1B2D] leading-relaxed p-3.5"
                />
              </div>

              {/* Optional Call to Action Button */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Call-to-Action Button Label (Optional)
                  </label>
                  <input
                    type="text"
                    value={actionText}
                    onChange={(e) => setActionText(e.target.value)}
                    placeholder="e.g. Review in Agent Portal"
                    className="w-full text-xs border-slate-300 rounded-md focus:border-[#0F1B2D] focus:ring-[#0F1B2D] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Call-to-Action URL (Optional)
                  </label>
                  <input
                    type="text"
                    value={actionUrl}
                    onChange={(e) => setActionUrl(e.target.value)}
                    placeholder="e.g. {{portalUrl}}/portal/agent/dashboard"
                    className="w-full text-xs border-slate-300 rounded-md focus:border-[#0F1B2D] focus:ring-[#0F1B2D] px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>

              {/* Actions Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setNewTemplateName("");
                    setNewTemplateCategory("GENERAL");
                    setNewTemplateSubject(subject);
                    setNewTemplateBody(body);
                    setShowSaveTemplateModal(true);
                  }}
                  className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                >
                  💾 Save as New Template
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSendTest}
                    disabled={isSendingTest || isSending}
                    className="px-3.5 py-2 text-xs font-semibold text-[#0F1B2D] border border-slate-300 hover:bg-slate-50 rounded-md transition-colors disabled:opacity-50"
                  >
                    {isSendingTest ? "Sending Test..." : "🧪 Send Test Email"}
                  </button>

                  <Button
                    onClick={() => setShowConfirmModal(true)}
                    disabled={isSending || isSendingTest || !subject.trim() || !body.trim()}
                    className="bg-[#0F1B2D] hover:bg-[#1a2c47] text-white font-semibold text-xs px-5 py-2 rounded-md shadow-sm border border-[#C6A96A] flex items-center gap-2"
                  >
                    <Send className="w-3.5 h-3.5 text-[#C6A96A]" />
                    {isSending ? "Broadcasting..." : `Send Bulk Broadcast`}
                  </Button>
                </div>
              </div>
            </Card>
          </div>

          {/* Right Column: Live Interactive Email Preview */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-[#C6A96A]" />
                Live Recipient Preview
              </span>
              <span className="text-[11px] text-slate-400">Previewing as: Rahul Sharma (Agent)</span>
            </div>

            {/* Email Card Container */}
            <div className="border border-slate-300 rounded-xl overflow-hidden shadow-md bg-white">
              {/* Email Top Brand Header */}
              <div className="bg-[#0F1B2D] p-5 text-left border-b-2 border-[#C6A96A]">
                <div className="text-lg font-extrabold text-white tracking-tight">
                  GGBA <span className="text-[#C6A96A] font-normal">GLOBAL</span>
                </div>
                <div className="text-[10px] uppercase tracking-widest text-slate-400 mt-1">
                  Immigration & Visa Advisory Platform
                </div>
              </div>

              {/* Email Body Content Preview */}
              <div className="p-6 space-y-4 bg-white">
                <div className="border-b border-slate-100 pb-3">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 block">
                    Subject Line
                  </span>
                  <h3 className="text-base font-bold text-[#111827] mt-0.5 leading-snug">
                    {renderedPreviewSubject}
                  </h3>
                </div>

                <div className="text-xs text-slate-700 leading-relaxed space-y-3 whitespace-pre-line font-sans">
                  {renderedPreviewBody}
                </div>

                {/* Simulated CTA Button */}
                {actionText && (
                  <div className="text-center pt-3 pb-1">
                    <span className="inline-block px-5 py-2.5 rounded-md bg-[#0F1B2D] text-white text-xs font-bold border border-[#C6A96A] shadow-sm">
                      {actionText} →
                    </span>
                  </div>
                )}
              </div>

              {/* Email Footer Preview */}
              <div className="bg-slate-50 p-4 border-t border-slate-200 text-left">
                <p className="text-[11px] text-slate-500 leading-relaxed mb-1">
                  This communication was sent by GGBA Global Administration to registered platform partners.
                </p>
                <p className="text-[10px] text-slate-400">
                  © {new Date().getFullYear()} Golden Gate Business Association (GGBA). All rights reserved.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: TEMPLATE LIBRARY ================= */}
      {activeTab === "templates" && (
        <div className="space-y-6">
          {/* Top Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* Category Pills */}
              {["ALL", "ANNOUNCEMENT", "REMINDER", "MARKETING", "SYSTEM", "GENERAL"].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    categoryFilter === cat
                      ? "bg-[#0F1B2D] text-white border-[#0F1B2D]"
                      : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {cat === "ALL" ? "All Categories" : cat.charAt(0) + cat.slice(1).toLowerCase()}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={templateSearch}
                  onChange={(e) => setTemplateSearch(e.target.value)}
                  placeholder="Search templates..."
                  className="w-full text-xs pl-9 pr-3 py-2 border-slate-300 rounded-md"
                />
              </div>

              <Button
                onClick={() => {
                  setNewTemplateName("");
                  setNewTemplateCategory("GENERAL");
                  setNewTemplateSubject("");
                  setNewTemplateBody("");
                  setShowSaveTemplateModal(true);
                }}
                className="bg-[#0F1B2D] hover:bg-[#1a2c47] text-white text-xs font-semibold px-4 py-2 rounded-md flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4 text-[#C6A96A]" />
                New Template
              </Button>
            </div>
          </div>

          {/* Templates Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredTemplates.map((tpl) => {
              const catTheme = CATEGORY_COLORS[tpl.category] || CATEGORY_COLORS.GENERAL;
              return (
                <Card
                  key={tpl.id}
                  className="p-5 flex flex-col justify-between border-slate-200 hover:shadow-md transition-shadow relative"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${catTheme.bg} ${catTheme.text} ${catTheme.border}`}
                      >
                        {tpl.isSystem ? `System • ${tpl.category}` : `Custom • ${tpl.category}`}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditModal(tpl)}
                          className="text-slate-400 hover:text-[#0F1B2D] p-1 rounded hover:bg-slate-100"
                          title="Edit template in database"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          className="text-slate-400 hover:text-red-600 p-1 rounded hover:bg-red-50"
                          title="Delete template"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h3 className="text-sm font-bold text-[#0F1B2D] mb-1.5 line-clamp-1">{tpl.name}</h3>

                    <p className="text-xs text-slate-600 font-medium line-clamp-2 mb-3">{tpl.subject}</p>

                    <p className="text-xs text-slate-500 line-clamp-4 leading-relaxed mb-4 bg-slate-50 p-2.5 rounded border border-slate-100 font-sans">
                      {tpl.body}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setPreviewModalTemplate(tpl)}
                        className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(tpl)}
                        className="text-xs font-semibold text-slate-600 hover:text-[#0F1B2D] flex items-center gap-1"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        Edit
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        applyTemplate(tpl);
                        setActiveTab("compose");
                      }}
                      className="px-3 py-1.5 text-xs font-bold bg-[#0F1B2D] text-white rounded hover:bg-[#1f3352] flex items-center gap-1.5 transition-colors"
                    >
                      Use in Composer
                      <ChevronRight className="w-3 h-3 text-[#C6A96A]" />
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>

          {filteredTemplates.length === 0 && (
            <div className="text-center py-12 text-slate-500 text-sm">
              No email templates found matching your search.
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: BROADCAST HISTORY ================= */}
      {activeTab === "history" && (
        <Card className="p-6 border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#0F1B2D]">Past Broadcast Campaigns</h2>
            <button
              onClick={loadLogs}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLogs ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {logs.length > 0 ? (
            <div className="w-full max-w-full overflow-x-auto">
              <table className="portal-table w-full text-left text-xs" style={{ minWidth: '720px' }}>
                <colgroup>
                  <col style={{ width: '18%' }} />
                  <col style={{ width: '28%' }} />
                  <col style={{ width: '16%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '14%' }} />
                </colgroup>
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider">
                    <th className="py-3 px-3">Date & Time</th>
                    <th className="py-3 px-3">Subject Line</th>
                    <th className="py-3 px-3">Target Audience</th>
                    <th className="py-3 px-3 text-center">Delivered</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3">Dispatched By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 text-slate-500 font-mono">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-800 break-words">{log.subject}</td>
                      <td className="py-3 px-3 text-slate-600">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold text-slate-700">
                          {log.targetAudience.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-slate-700">
                        {log.sentCount} / {log.recipientCount}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            log.status === "SENT"
                              ? "bg-emerald-100 text-emerald-800"
                              : log.status === "PARTIAL"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-500 break-words">{log.sentByEmail || "Admin"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-12 text-slate-400 text-sm">
              No bulk broadcasts have been executed yet.
            </div>
          )}
        </Card>
      )}

      {/* ================= MODAL: CONFIRM BROADCAST ================= */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-lg font-bold text-[#0F1B2D] mb-2 flex items-center gap-2">
              <Send className="w-5 h-5 text-[#C6A96A]" />
              Confirm Bulk Email Broadcast
            </h3>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              You are about to dispatch this email broadcast. Please verify the campaign details below:
            </p>

            <div className="space-y-2 bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs mb-5">
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Target Audience:</span>
                <span className="font-bold text-[#0F1B2D]">{audienceLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Subject:</span>
                <span className="font-bold text-[#0F1B2D] truncate max-w-[200px]">{subject}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Safeguard Mode:</span>
                <span className="font-bold text-emerald-700">Local Routing Safe</span>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-md"
              >
                Cancel
              </button>
              <Button
                onClick={handleSendBulk}
                className="bg-[#0F1B2D] hover:bg-[#1a2c47] text-white text-xs font-semibold px-4 py-2 rounded-md"
              >
                Confirm & Launch Broadcast
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: SAVE AS NEW TEMPLATE ================= */}
      {showSaveTemplateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0F1B2D] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#C6A96A]" />
                  Save as Reusable Template
                </h3>
                <span className="text-xs text-slate-500">
                  Save this template into your PostgreSQL library for future broadcasts.
                </span>
              </div>
              <button
                onClick={() => setShowSaveTemplateModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Template Name
                </label>
                <input
                  type="text"
                  value={newTemplateName}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  placeholder="e.g. Monthly Visa Quota Announcement"
                  className="w-full text-xs border-slate-300 rounded-md px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Category
                </label>
                <select
                  value={newTemplateCategory}
                  onChange={(e) => setNewTemplateCategory(e.target.value as EmailTemplate["category"])}
                  className="w-full text-xs border-slate-300 rounded-md py-1.5"
                >
                  <option value="ANNOUNCEMENT">Announcement</option>
                  <option value="REMINDER">Reminder</option>
                  <option value="MARKETING">Marketing & Launch</option>
                  <option value="SYSTEM">System & Maintenance</option>
                  <option value="GENERAL">General Notice</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Email Subject
                </label>
                <input
                  type="text"
                  value={newTemplateSubject}
                  onChange={(e) => setNewTemplateSubject(e.target.value)}
                  placeholder="e.g. Important Update Regarding Your Account"
                  className="w-full text-xs border-slate-300 rounded-md px-3 py-2 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Email Body
                </label>
                <textarea
                  rows={8}
                  value={newTemplateBody}
                  onChange={(e) => setNewTemplateBody(e.target.value)}
                  placeholder="Write email body with {{firstName}}, {{companyName}}, etc."
                  className="w-full text-xs border-slate-300 rounded-md p-3 leading-relaxed"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSaveTemplateModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-md"
              >
                Cancel
              </button>
              <Button
                onClick={handleSaveAsTemplate}
                disabled={isSavingNew || !newTemplateName.trim() || !newTemplateSubject.trim() || !newTemplateBody.trim()}
                className="bg-[#0F1B2D] hover:bg-[#1a2c47] text-white text-xs font-semibold px-4 py-2 rounded-md"
              >
                {isSavingNew ? "Saving..." : "Save Template to Database"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: PREVIEW TEMPLATE ================= */}
      {previewModalTemplate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0F1B2D]">{previewModalTemplate.name}</h3>
                <span className="text-xs text-slate-500">Category: {previewModalTemplate.category}</span>
              </div>
              <button
                onClick={() => setPreviewModalTemplate(null)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 p-4 rounded-lg border text-xs space-y-3">
              <div>
                <span className="font-bold text-slate-600">Subject: </span>
                <span className="font-semibold text-slate-900">{previewModalTemplate.subject}</span>
              </div>
              <div className="whitespace-pre-line text-slate-700 leading-relaxed font-sans pt-2 border-t border-slate-200">
                {previewModalTemplate.body}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                onClick={() => {
                  applyTemplate(previewModalTemplate);
                  setPreviewModalTemplate(null);
                  setActiveTab("compose");
                }}
                className="bg-[#0F1B2D] text-white text-xs font-semibold px-4 py-2 rounded-md"
              >
                Load into Composer →
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: EDIT TEMPLATE IN DATABASE ================= */}
      {editingTemplate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0F1B2D] flex items-center gap-2">
                  <Edit className="w-4 h-4 text-[#C6A96A]" />
                  Edit Template
                </h3>
                <span className="text-xs text-slate-500">
                  Update this template directly in the PostgreSQL database.
                </span>
              </div>
              <button
                onClick={() => setEditingTemplate(null)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Template Name
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full text-xs border-slate-300 rounded-md px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Category
                </label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as EmailTemplate["category"])}
                  className="w-full text-xs border-slate-300 rounded-md py-1.5"
                >
                  <option value="ANNOUNCEMENT">Announcement</option>
                  <option value="REMINDER">Reminder</option>
                  <option value="MARKETING">Marketing & Launch</option>
                  <option value="SYSTEM">System & Maintenance</option>
                  <option value="GENERAL">General Notice</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Email Subject
                </label>
                <input
                  type="text"
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="w-full text-xs border-slate-300 rounded-md px-3 py-2 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Email Body
                </label>
                <textarea
                  rows={8}
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  className="w-full text-xs border-slate-300 rounded-md p-3 leading-relaxed"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-md"
              >
                Cancel
              </button>
              <Button
                onClick={handleSaveEditedTemplate}
                disabled={isSavingEdit || !editName.trim() || !editSubject.trim() || !editBody.trim()}
                className="bg-[#0F1B2D] hover:bg-[#1a2c47] text-white text-xs font-semibold px-4 py-2 rounded-md"
              >
                {isSavingEdit ? "Saving..." : "Save Changes to Database"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
