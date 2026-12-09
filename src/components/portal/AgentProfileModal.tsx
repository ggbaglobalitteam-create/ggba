"use client";

import DocumentAssessment from "./DocumentAssessment";
import React, { useEffect } from "react";
import {
  X,
  Building2,
  User,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  ShieldCheck,
  FileText,
  ExternalLink,
  Download,
  AlertCircle,
  FileCheck2,
  KeyRound,
} from "lucide-react";
import { Button } from "@/components/portal/Button";
import { StatusBadge } from "@/components/portal/StatusBadge";
import { formatAgentRef } from "@/lib/displayId";

export type AgentDocumentItem = {
  id: string;
  type: string;
  fileName: string;
  fileUrl: string;
  status: string;
  createdAt?: string;
};

export type FullAgentData = {
  id: string; // agentId
  companyName?: string | null;
  businessRegistrationNo?: string | null;
  taxId?: string | null;
  directorId?: string | null;
  address?: string | null;
  status?: string | null;
  createdAt?: string | null;
  user?: {
    id?: string;
    firstName?: string | null;
    lastName?: string | null;
    email?: string | null;
    phone?: string | null;
    suspended?: boolean;
    createdAt?: string | null;
  } | null;
  documents?: AgentDocumentItem[] | null;
};

interface AgentProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  agent: FullAgentData | null;
  onStatusUpdate?: (agentId: string, status: "APPROVED" | "REJECTED") => Promise<void>;
  onSuspendToggle?: (userId: string, currentSuspended: boolean) => Promise<void>;
  onResetPassword?: () => void;
}

function formatDocType(type: string) {
  if (type === "BUSINESS_REGISTRATION") return "Business Registration Certificate";
  if (type === "TAX_PAN") return "Tax / PAN Certificate";
  if (type === "IDENTITY_DOCUMENT") return "Identity Document / Director ID";
  return type.replace(/_/g, " ");
}

export function AgentProfileModal({
  isOpen,
  onClose,
  agent,
  onStatusUpdate,
  onSuspendToggle,
  onResetPassword,
}: AgentProfileModalProps) {
  const [updatingStatus, setUpdatingStatus] = React.useState(false);
  const [updatingSuspend, setUpdatingSuspend] = React.useState(false);

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "auto";
    };
  }, [isOpen, onClose]);

  if (!isOpen || !agent) return null;

  const repName = `${agent.user?.firstName || ""} ${agent.user?.lastName || ""}`.trim() || "Agent Representative";
  const agentStatus = (agent.status || "PENDING").toUpperCase();
  const isSuspended = Boolean(agent.user?.suspended);

  const handleStatus = async (status: "APPROVED" | "REJECTED") => {
    if (!onStatusUpdate) return;
    setUpdatingStatus(true);
    try {
      await onStatusUpdate(agent.id, status);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSuspend = async () => {
    if (!onSuspendToggle || !agent.user?.id) return;
    setUpdatingSuspend(true);
    try {
      await onSuspendToggle(agent.user.id, isSuspended);
    } finally {
      setUpdatingSuspend(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-gray-150 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-[#162032] via-[#1e2d44] to-[#162032] text-white p-5 sm:p-6 relative flex items-start justify-between">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-white/10 text-[#C6A96A] border border-white/10 flex items-center justify-center flex-shrink-0 shadow-inner">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight text-white">
                  {agent.companyName || "Registered Agency Profile"}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                    agentStatus === "APPROVED"
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                      : agentStatus === "REJECTED"
                      ? "bg-red-500/20 text-red-300 border border-red-500/30"
                      : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                  }`}
                >
                  <ShieldCheck className="w-3 h-3" />
                  {agentStatus} AGENT
                </span>
                {isSuspended && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-red-600 text-white">
                    SUSPENDED
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-300 mt-1">
                <span>Agent Ref: <strong className="text-white">{formatAgentRef(agent.id)}</strong></span>
                {agent.createdAt && (
                  <span>
                    Registered: <strong className="text-white">{new Date(agent.createdAt).toLocaleDateString()}</strong>
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body - Scrollable */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 bg-[#F9FAFC]">
          {/* Section 1: Business & Legal Details */}
          <div className="bg-white rounded-xl p-4 sm:p-5 border border-gray-150 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2 border-b border-gray-100 pb-2.5">
              <Briefcase className="w-3.5 h-3.5 text-[#C6A96A]" />
              Business & Legal Registration
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-gray-500 font-medium">Registered Business Name</span>
                <p className="font-bold text-gray-900 text-sm mt-0.5">
                  {agent.companyName || "Not provided"}
                </p>
              </div>

              <div>
                <span className="text-gray-500 font-medium">Business Registration / License No.</span>
                <p className="font-bold text-gray-900 text-sm mt-0.5 font-mono">
                  {agent.businessRegistrationNo || "—"}
                </p>
              </div>

              <div>
                <span className="text-gray-500 font-medium">Tax ID / PAN</span>
                <p className="font-bold text-gray-900 text-sm mt-0.5 font-mono">
                  {agent.taxId || "—"}
                </p>
              </div>

              <div>
                <span className="text-gray-500 font-medium">Director Identification ID</span>
                <p className="font-bold text-gray-900 text-sm mt-0.5 font-mono">
                  {agent.directorId || "—"}
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Registered Office Address */}
          <div className="bg-white rounded-xl p-4 sm:p-5 border border-gray-150 shadow-sm space-y-3">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2 border-b border-gray-100 pb-2.5">
              <MapPin className="w-3.5 h-3.5 text-[#C6A96A]" />
              Registered Office Address
            </h3>

            <p className="text-sm font-semibold text-gray-800 leading-relaxed">
              {agent.address || "Address has not been provided by the agent yet."}
            </p>
          </div>

          {/* Section 3: Representative Contact Details */}
          <div className="bg-white rounded-xl p-4 sm:p-5 border border-gray-150 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2 border-b border-gray-100 pb-2.5">
              <User className="w-3.5 h-3.5 text-[#C6A96A]" />
              Primary Representative Contact
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <span className="text-gray-500 font-medium">Representative Name</span>
                <p className="font-bold text-gray-900 text-sm mt-0.5">{repName}</p>
              </div>

              <div>
                <span className="text-gray-500 font-medium">Email Address</span>
                <p className="mt-0.5">
                  {agent.user?.email ? (
                    <a
                      href={`mailto:${agent.user.email}`}
                      className="text-sm font-bold text-blue-600 hover:underline flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {agent.user.email}
                    </a>
                  ) : (
                    "—"
                  )}
                </p>
              </div>

              <div>
                <span className="text-gray-500 font-medium">Phone / WhatsApp</span>
                <p className="mt-0.5">
                  {agent.user?.phone ? (
                    <a
                      href={`tel:${agent.user.phone}`}
                      className="text-sm font-bold text-emerald-600 hover:underline flex items-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      {agent.user.phone}
                    </a>
                  ) : (
                    "—"
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Section 4: KYC Verification Documents */}
          <div className="bg-white rounded-xl p-4 sm:p-5 border border-gray-150 shadow-sm space-y-3">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2 border-b border-gray-100 pb-2.5">
              <FileCheck2 className="w-3.5 h-3.5 text-[#C6A96A]" />
              KYC Verification Documents
            </h3>

            {Array.isArray(agent.documents) && agent.documents.length > 0 ? (
              <div className="divide-y divide-gray-100">
                {agent.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-gray-900">{formatDocType(doc.type)}</div>
                        <div className="text-[11px] text-gray-500 font-medium mt-0.5 break-all">{doc.fileName}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:self-center pl-12 sm:pl-0">
                      <StatusBadge status={doc.status || "UPLOADED"} />
                      {doc.type === "IDENTITY_DOCUMENT" && doc.fileUrl?.startsWith("/api/secure-files/") && <DocumentAssessment scope="AGENT" id={doc.id} fileUrl={doc.fileUrl} />}
                      {doc.fileUrl && (
                        <>
                          <a
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-sm"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Preview
                          </a>
                          <a
                            href={doc.fileUrl}
                            download={doc.fileName}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#F6F8FB] text-gray-700 hover:bg-gray-200 transition-colors"
                            title="Download document"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-gray-400 font-medium bg-[#F6F8FB] rounded-xl border border-dashed border-gray-200">
                <AlertCircle className="w-5 h-5 mx-auto mb-1 text-gray-300" />
                No verification documents uploaded yet.
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer - Actions */}
        <div className="p-4 sm:p-5 bg-white border-t border-gray-150 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {onStatusUpdate && (
              <>
                {agentStatus !== "APPROVED" && (
                  <Button
                    size="sm"
                    onClick={() => handleStatus("APPROVED")}
                    disabled={updatingStatus}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  >
                    {updatingStatus ? "Updating..." : "Approve Agent"}
                  </Button>
                )}

                {agentStatus !== "REJECTED" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleStatus("REJECTED")}
                    disabled={updatingStatus}
                    className="text-red-600 border-red-200 hover:bg-red-50 font-bold"
                  >
                    {updatingStatus ? "Updating..." : "Reject Agent"}
                  </Button>
                )}
              </>
            )}

            {onSuspendToggle && agent.user?.id && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleSuspend}
                disabled={updatingSuspend}
                className={isSuspended ? "text-emerald-700 border-emerald-200 hover:bg-emerald-50" : "text-gray-600 border-gray-200 hover:bg-gray-100"}
              >
                {updatingSuspend ? "Updating..." : isSuspended ? "Unsuspend User" : "Suspend User"}
              </Button>
            )}

            {onResetPassword && (
              <Button
                size="sm"
                variant="outline"
                onClick={onResetPassword}
                className="text-amber-800 border-amber-300 hover:bg-amber-50 font-bold flex items-center gap-1.5 shadow-sm"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                Reset Password
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a href={`/api/agents/${encodeURIComponent(agent.id)}/profile/pdf`}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F1B2D] underline">
              <Download className="h-4 w-4" /> Download registration PDF
            </a>
            <Button variant="outline" onClick={onClose} className="px-5 border-gray-200">
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
