"use client";

import { useState } from "react";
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

export function ResetPasswordModal({ isOpen, onClose, user, onSuccess }: ResetPasswordModalProps) {
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  if (!isOpen || !user) return null;

  const handleSendResetLink = async () => {
    try {
      setLoading(true);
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
    } catch {
      setFeedback({ type: "error", message: "Failed to send reset link. Network error." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="reset-title"
        onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}
        className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <h2 id="reset-title" className="text-lg font-bold">Reset agent password</h2>
        <p className="text-sm text-gray-600">Send a password reset link to {user.email}.</p>
        {feedback && <p role={feedback.type === "error" ? "alert" : "status"}>{feedback.message}</p>}
        <div className="flex justify-end gap-3">
          <button autoFocus type="button" onClick={() => { setFeedback(null); onClose(); }}>Close</button>
          <Button disabled={loading || feedback?.type === "success"} onClick={handleSendResetLink}>
            {loading ? "Sending…" : "Send reset link"}
          </Button>
        </div>
      </section>
    </div>
  );
}
