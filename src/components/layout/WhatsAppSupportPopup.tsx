"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CheckCheck, Clock, ExternalLink, Send, Sparkles, X } from "lucide-react";

import { track } from "@/lib/analytics/track";
import {
  buildWhatsAppChatUrl,
  getSupportWhatsAppDisplay,
  isSupportDeskOnline,
} from "@/lib/whatsapp/config";

type SupportTopic = {
  id: string;
  label: string;
  starter: string;
};

const SUPPORT_TOPICS: SupportTopic[] = [
  {
    id: "visa_inquiry",
    label: "Visa Inquiry",
    starter: "Hello GGBA Global, I would like information about visa requirements and processing.",
  },
  {
    id: "agent_partnership",
    label: "Agent Support",
    starter: "Hello GGBA Global, I have a question regarding agent registration / partner KYC.",
  },
  {
    id: "application_status",
    label: "Application Status",
    starter: "Hello GGBA Global, I need an update on my visa application status.",
  },
  {
    id: "document_help",
    label: "Document Help",
    starter: "Hello GGBA Global, I need assistance with document uploads or verification.",
  },
];

const NUDGE_DISMISSED_KEY = "ggba_wa_nudge_dismissed";

function WhatsAppBrandIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="currentColor" aria-hidden="true">
      <path d="M16 3C8.82 3 3 8.82 3 16c0 2.31.61 4.57 1.77 6.56L3.4 28.6l6.21-1.34A12.94 12.94 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3zm0 23.62c-2.06 0-4.08-.56-5.84-1.61l-.42-.25-3.69.8.8-3.6-.27-.44A10.6 10.6 0 0 1 5.38 16c0-5.86 4.76-10.62 10.62-10.62 5.86 0 10.62 4.76 10.62 10.62 0 5.86-4.76 10.62-10.62 10.62zm5.82-7.95c-.32-.16-1.88-.93-2.17-1.03-.29-.11-.5-.16-.71.16-.21.32-.82 1.03-1 1.24-.18.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.18-.32-.02-.49.14-.65.14-.14.32-.37.48-.55.16-.18.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.71-1.72-.98-2.36-.26-.62-.52-.54-.71-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66s1.15 3.09 1.31 3.3c.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.68.77.24 1.47.21 2.02.13.62-.09 1.88-.77 2.15-1.51.27-.74.27-1.38.19-1.51-.08-.13-.29-.21-.61-.37z" />
    </svg>
  );
}

/**
 * Floating WhatsApp Business support widget shown on the home page and public pages.
 * Uses universal `wa.me` deep links so it works seamlessly with both regular WhatsApp
 * and WhatsApp Business apps.
 */
export default function WhatsAppSupportPopup({
  supportNumber,
}: {
  supportNumber?: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [showNudge, setShowNudge] = useState(false);
  const [selectedTopicId, setSelectedTopicId] = useState<string>(SUPPORT_TOPICS[0].id);
  const [visitorRef, setVisitorRef] = useState("");
  const [message, setMessage] = useState(SUPPORT_TOPICS[0].starter);
  const [isCustomMessage, setIsCustomMessage] = useState(false);
  const [deskOnline, setDeskOnline] = useState(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const resolvedSupportNumber = getSupportWhatsAppDisplay(supportNumber);
  const isHiddenRoute = Boolean(
    !resolvedSupportNumber ||
      pathname?.startsWith("/portal") ||
      pathname?.startsWith("/certificate")
  );
  const isHomePage = pathname === "/";

  useEffect(() => {
    setDeskOnline(isSupportDeskOnline());
    const interval = window.setInterval(() => {
      setDeskOnline(isSupportDeskOnline());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (isHiddenRoute || !isHomePage) {
      setShowNudge(false);
      return;
    }
    try {
      if (window.sessionStorage.getItem(NUDGE_DISMISSED_KEY) === "1") return;
    } catch {
      // Ignore storage failures
    }
    const timer = window.setTimeout(() => {
      setShowNudge(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [isHiddenRoute, isHomePage]);

  useEffect(() => {
    if (!open) return;
    setShowNudge(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [open]);

  const selectedTopic = useMemo(
    () => SUPPORT_TOPICS.find((t) => t.id === selectedTopicId) ?? SUPPORT_TOPICS[0],
    [selectedTopicId]
  );

  if (isHiddenRoute) return null;

  const dismissNudge = () => {
    setShowNudge(false);
    try {
      window.sessionStorage.setItem(NUDGE_DISMISSED_KEY, "1");
    } catch {
      // Ignore storage failures
    }
  };

  const handleSelectTopic = (topic: SupportTopic) => {
    setSelectedTopicId(topic.id);
    if (!isCustomMessage) {
      setMessage(topic.starter);
    }
  };

  const handleStartChat = (event: React.FormEvent) => {
    event.preventDefault();
    const parts: string[] = [];
    if (visitorRef.trim()) {
      parts.push(`[Name / Ref: ${visitorRef.trim()}]`);
    }
    parts.push(`[Topic: ${selectedTopic.label}]`);
    parts.push(message.trim() || selectedTopic.starter);

    const url = buildWhatsAppChatUrl(parts.join("\n"), supportNumber);
    if (!url) return;
    track("whatsapp_support_click", {
      topic: selectedTopic.id,
      page: pathname || "/",
    });

    window.open(url, "_blank", "noopener,noreferrer");
  };

  const supportPhoneDisplay = resolvedSupportNumber;

  return (
    <div className="fixed bottom-5 left-5 z-50 flex flex-col items-start gap-3">
      {open ? (
        <div
          role="dialog"
          aria-label="GGBA WhatsApp Business Support"
          aria-modal="false"
          className="ui-card max-h-[calc(100dvh-6rem)] w-[min(21.5rem,calc(100vw-2.5rem))] overflow-y-auto overscroll-contain sm:w-[23.5rem]"
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-[#0F1B2D] px-4 py-3.5 text-white">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-ggba-navy shadow-sm">
                <WhatsAppBrandIcon className="h-5 w-5" />
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0F1B2D] ${
                    deskOnline ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold tracking-tight">GGBA Support Desk</span>
                  <span className="rounded bg-[#C6A96A]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#E8D2A0]">
                    WhatsApp
                  </span>
                </div>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-300">
                  <Clock className="h-3 w-3 text-[#C6A96A]" />
                  {deskOnline
                    ? "Online now · Typically replies fast"
                    : "Mon–Fri 10:00–18:00 (Georgia Time)"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
              aria-label="Close WhatsApp support popup"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* WhatsApp-style welcome chat preview */}
          <div
            className="px-4 py-3.5 border-b border-gray-100"
            style={{
              backgroundColor: "#EFEAE2",
              backgroundImage:
                "radial-gradient(rgba(15,27,45,0.04) 1px, transparent 1px)",
              backgroundSize: "16px 16px",
            }}
          >
            <div className="max-w-[92%] rounded-xl rounded-tl-sm bg-white px-3.5 py-2.5 shadow-sm border border-black/5">
              <p className="text-xs font-semibold text-[#0F1B2D] mb-1">
                GGBA Global Official Support
              </p>
              <p className="text-xs leading-relaxed text-gray-700">
                Hello! Need help with a visa application, agent onboarding, or documents? Choose a topic below and chat directly with us on WhatsApp.
              </p>
              <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-gray-400">
                <span>{supportPhoneDisplay}</span>
                <CheckCheck className="h-3 w-3 text-[#34B7F1]" />
              </div>
            </div>
          </div>

          {/* Interactive form */}
          <form onSubmit={handleStartChat} className="p-4 space-y-3 bg-white">
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                Select Inquiry Topic
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SUPPORT_TOPICS.map((topic) => {
                  const active = topic.id === selectedTopicId;
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => handleSelectTopic(topic)}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? "bg-[#0F1B2D] text-white shadow-sm"
                          : "border border-gray-200 bg-gray-50 text-gray-700 hover:border-[#C6A96A] hover:bg-amber-50/40"
                      }`}
                    >
                      {topic.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <input
                type="text"
                value={visitorRef}
                onChange={(e) => setVisitorRef(e.target.value)}
                placeholder="Your Name or App Ref (optional)"
                maxLength={80}
                className="w-full rounded-lg border border-gray-200 bg-[#F8FAFC] px-3 py-2 text-xs text-gray-800 placeholder:text-gray-400 focus:border-[#C6A96A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/15"
              />
            </div>

            <div>
              <textarea
                ref={inputRef}
                rows={3}
                value={message}
                onChange={(e) => {
                  setIsCustomMessage(true);
                  setMessage(e.target.value);
                }}
                placeholder="Type your message for our support team..."
                maxLength={500}
                className="w-full resize-none rounded-lg border border-gray-200 bg-[#F8FAFC] px-3 py-2 text-xs text-gray-800 placeholder:text-gray-400 focus:border-[#C6A96A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/15"
              />
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1ebe5d] focus:outline-none focus:ring-2 focus:ring-[#25D366]/40"
            >
              <Send className="h-4 w-4" />
              <span>Start WhatsApp Chat</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-80" />
            </button>

            <p className="text-center text-[10px] text-gray-400">
              Opens in WhatsApp Messenger or WhatsApp Business
            </p>
          </form>
        </div>
      ) : null}

      {/* Home page subtle support nudge */}
      {!open && showNudge ? (
        <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-300 max-w-[260px]">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex items-center gap-2 text-left"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[#C6A96A]" />
            <span className="text-xs font-medium text-[#0F1B2D]">
              Need visa or agent help?{" "}
              <span className="font-semibold text-[#128C7E] underline decoration-[#25D366]/60">
                Chat on WhatsApp
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={dismissNudge}
            className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="Dismiss WhatsApp prompt"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="group relative inline-flex h-12 items-center gap-2.5 rounded-full bg-[#25D366] px-3.5 text-white shadow-[0_10px_28px_-6px_rgba(37,211,102,0.55)] transition hover:bg-[#1ebe5d] hover:shadow-[0_14px_32px_-6px_rgba(37,211,102,0.7)] focus:outline-none focus:ring-2 focus:ring-[#25D366]/50"
        aria-label={open ? "Close WhatsApp support" : "Open WhatsApp support"}
      >
        <WhatsAppBrandIcon className="h-6 w-6 shrink-0" />
        <span className="hidden sm:inline text-xs font-bold tracking-wide pr-0.5">
          WhatsApp Support
        </span>
        {deskOnline ? (
          <span
            className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-400"
            title="Support online"
          />
        ) : null}
      </button>
    </div>
  );
}
