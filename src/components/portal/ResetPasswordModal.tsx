"use client";

import React, { useState } from "react";
import {
  KeyRound,
  X,
  Mail,
  Copy,
  Check,
  RefreshCw,
  Eye,
  EyeOff,
  Building2,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/portal/Button";

export interface ResetPasswordUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  agent?: {
    id?: string;
    companyName?: string | null;
  } | null;
}

interface ResetPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: ResetPasswordUser | null;
  onSuccess?: (message: string) => void;
}

function generateMemorableStrongPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#$%";
  const prefixes = ["Ggba", "Apex", "Global", "Pass", "Agent"];
  const randomPrefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  const specialChars = ["!", "@", "#", "$", "%"];
  const randomSpecial = specialChars[Math.floor(Math.random() * specialChars.length)];
  const randomSuffix = Array.from({ length: 2 }, () => chars[Math.floor(Math.random() * 52)]).join("");
  return `${randomPrefix}#${randomNum}${randomSpecial}${randomSuffix}`;
}

export function ResetPasswordModal({
  isOpen,
  onClose,
  user,
  onSuccess,
}: ResetPasswordModalProps) {
  const [directPassword, setDirectPassword] = useState("");
  const [showDirectPassword, setShowDirectPassword] = useState(false);
  const [sendEmailToAgent, setSendEmailToAgent] = useState(true);
  const [copied, setCopied] = useState(false);

  const [loadingLink, setLoadingLink] = useState(false);
  const [loadingDirect, setLoadingDirect] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  if (!isOpen || !user) return null;

  const agentName = `${user.firstName} ${user.lastName}`.trim();
  const agencyName = user.agent?.companyName || "GGBA Registered Agency";
  const initials = `${user.firstName[0] || ""}${user.lastName[0] || ""}`.toUpperCase() || "AG";

  const handleGeneratePassword = () => {
    const pw = generateMemorableStrongPassword();
    setDirectPassword(pw);
    setShowDirectPassword(true);
  };

  const handleCopyPassword = () => {
    if (!directPassword) return;
    navigator.clipboard.writeText(directPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendResetLink = async () => {
    try {
      setLoadingLink(true);
      setFeedback(null);

      const res = await fetch(`/api/users/${encodeURIComponent(user.id)}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SEND_LINK" }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setFeedback({ type: "error", message: data?.error || "Failed to send reset link." });
        return;
      }

      setFeedback({
        type: "success",
        message: `Password reset link sent to ${user.email} (valid 24h).`,
      });
      onSuccess?.(`Password reset link dispatched to ${user.email}`);
    } catch (err) {
      setFeedback({ type: "error", message: "Failed to send reset link. Network error." });
    } finally {
      setLoadingLink(false);
    }
  };

  const handleDirectReset = async () => {
    if (!directPassword || directPassword.length < 6) {
      setFeedback({ type: "error", message: "Password must be at least 6 characters long." });
      return;
    }

    try {
      setLoadingDirect(true);
      setFeedback(null);

      const res = await fetch(`/api/users/${encodeURIComponent(user.id)}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "DIRECT_RESET",
          newPassword: directPassword,
          sendEmailToAgent,
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setFeedback({ type: "error", message: data?.error || "Failed to update password." });
        return;
      }

      setFeedback({
        type: "success",
        message: `Password successfully updated for ${agentName}.${sendEmailToAgent ? " Credentials emailed to agent." : ""}`,
      });
      onSuccess?.(`Password updated for ${agentName}`);
    } catch (err) {
      setFeedback({ type: "error", message: "Failed to update password. Network error." });
    } finally {
      setLoadingDirect(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="bg-white rounded-2xl shadow-2xl border border-gray-150 w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-white">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/60 flex items-center justify-center text-[#B8860B]">
              <KeyRound className="w-5 h-5 text-[#C6A96A]" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 tracking-tight">Reset Agent Password</h2>
              <p className="text-xs text-gray-500 font-medium">Assign new credentials or send a self-service reset link</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Agent Information Card */}
          <div className="p-4 bg-slate-50 border border-gray-200/70 rounded-xl flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#0F1B2D] text-[#C6A96A] font-black text-sm flex items-center justify-center shadow-sm flex-shrink-0">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-gray-900 leading-tight">{agentName}</h3>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                  {user.role}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-gray-600 font-medium mt-0.5">
                <Building2 className="w-3.5 h-3.5 text-[#C6A96A]" />
                <span className="truncate">{agencyName}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-gray-500 mt-0.5">
                <Mail className="w-3.5 h-3.5 text-gray-400" />
                <span className="font-mono text-[11px] truncate">{user.email}</span>
              </div>
            </div>
          </div>

          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 ${
                feedback.type === "success"
                  ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                  : "bg-red-50 border border-red-200 text-red-800"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              )}
              <span className="font-medium leading-relaxed">{feedback.message}</span>
            </div>
          )}

          {/* Option 1: Send Reset Link via Email */}
          <div className="space-y-2.5 pb-5 border-b border-gray-150">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                  1. Send Password Reset Link via Email
                </h4>
                <p className="text-xs text-gray-500 mt-0.5">
                  Send a secure 24-hour reset link to the agent's verified email address.
                </p>
              </div>
            </div>
            <button
              onClick={handleSendResetLink}
              disabled={loadingLink}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0F1B2D] text-white hover:bg-slate-800 font-semibold text-xs transition shadow-sm flex items-center justify-center gap-2 border border-[#C6A96A]/40 disabled:opacity-60"
            >
              <Mail className="w-3.5 h-3.5 text-[#C6A96A]" />
              {loadingLink ? "Sending Reset Email..." : "Send Reset Link to Agent"}
            </button>
          </div>

          {/* Option 2: Set Direct Temporary Password */}
          <div className="space-y-3">
            <div>
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                2. Set Direct Temporary Password
              </h4>
              <p className="text-xs text-gray-500 mt-0.5">
                Create and assign a new temporary password for the agent immediately.
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                Temporary Password
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type={showDirectPassword ? "text" : "password"}
                    value={directPassword}
                    onChange={(e) => setDirectPassword(e.target.value)}
                    placeholder="e.g., Ggba#8492!xk"
                    className="w-full pl-3.5 pr-16 py-2 text-xs font-mono border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#C6A96A] bg-white transition"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 text-gray-400">
                    <button
                      type="button"
                      onClick={() => setShowDirectPassword(!showDirectPassword)}
                      className="p-1 hover:text-gray-600 rounded"
                      title={showDirectPassword ? "Hide password" : "Show password"}
                      tabIndex={-1}
                    >
                      {showDirectPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    {directPassword && (
                      <button
                        type="button"
                        onClick={handleCopyPassword}
                        className="p-1 hover:text-gray-600 rounded text-amber-700"
                        title="Copy password"
                        tabIndex={-1}
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleGeneratePassword}
                  className="px-3 py-2 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300/60 rounded-xl transition flex items-center gap-1.5 flex-shrink-0 shadow-sm"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Generate
                </button>
              </div>
            </div>

            {/* Checkbox */}
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-700 font-medium pt-1">
              <input
                type="checkbox"
                checked={sendEmailToAgent}
                onChange={(e) => setSendEmailToAgent(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-[#0F1B2D] focus:ring-[#C6A96A]"
              />
              <span>Email new password to agent's registered email</span>
            </label>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleDirectReset}
                disabled={loadingDirect || !directPassword || directPassword.length < 6}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0F1B2D] text-white hover:bg-slate-800 font-bold text-xs transition shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loadingDirect ? "Updating Password..." : "Update Password"}
              </button>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-gray-50 border-t border-gray-150 flex items-center justify-end">
          <Button variant="outline" onClick={onClose} className="px-4 text-xs">
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
