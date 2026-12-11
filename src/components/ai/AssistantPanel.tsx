"use client";

import React, { useEffect, useRef, useState } from "react";
import { Send, Sparkles, X } from "lucide-react";

import { matchFaq } from "@/lib/ai/faqKnowledgeBase";
import type { FaqEntry, FaqLink } from "@/lib/ai/faqTypes";
import { track } from "@/lib/analytics/track";
import { buildWhatsAppChatUrl } from "@/lib/whatsapp/config";

type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  links?: FaqLink[];
  guidance?: boolean;
};

function uid() {
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

interface AssistantPanelProps {
  entries: FaqEntry[];
  suggestions: string[];
  onClose?: () => void;
  className?: string;
}

/** Shared chat panel used by the public widget and the portal drawer. */
export default function AssistantPanel({
  entries,
  suggestions,
  onClose,
  className = "",
}: AssistantPanelProps) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi, I am the GGBA Global assistant. Ask me anything about visas, documents, payments or the portal.",
    },
  ]);
  const inputRef = useRef<HTMLInputElement>(null);
  const liveRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose?.();
    };
    if (onClose) window.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [onClose]);

  useEffect(() => {
    liveRef.current?.scrollTo({ top: liveRef.current.scrollHeight });
  }, [messages]);

  const send = (question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;

    setMessages((prev) => [...prev, { id: uid(), role: "user", text: trimmed }]);
    setInput("");

    const match = matchFaq(trimmed, entries);
    if (match) {
      setMessages((prev) => [
        ...prev,
        {
          id: uid(),
          role: "assistant",
          text: match.entry.answer,
          links: match.entry.links,
          guidance: true,
        },
      ]);
      return;
    }

    track("chatbot_unanswered");
    const whatsappHref = buildWhatsAppChatUrl("Hello I need help with a question");
    setMessages((prev) => [
      ...prev,
      {
        id: uid(),
        role: "assistant",
        text: "I could not find a precise answer for that. Our team can help — send a message through the contact page and include your application reference if you have one.",
        links: [
          { label: "Contact us", href: "/pages/contact" },
          ...(whatsappHref ? [{ label: "WhatsApp us", href: whatsappHref }] : []),
        ],
      },
    ]);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    send(input);
  };

  return (
    <div
      role={onClose ? "dialog" : undefined}
      aria-label={onClose ? "GGBA Global assistant" : undefined}
      className={`flex h-[28rem] min-h-0 flex-col overflow-hidden ${onClose
        ? "ui-card max-h-[calc(100dvh-6rem)] w-[min(22rem,calc(100vw-2.5rem))] sm:w-96"
        : "max-h-[calc(100dvh-7rem)]"} ${className}`}
    >
      {onClose && <div className="flex items-center justify-between bg-[#0F1B2D] px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#C6A96A]" />
          <span className="text-sm font-semibold">GGBA Assistant</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid h-11 w-11 place-items-center rounded-md hover:bg-white/10"
          aria-label="Close assistant"
        >
          <X className="h-4 w-4" />
        </button>
      </div>}

      <div ref={liveRef} aria-live="polite" className="ui-wrap min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
              message.role === "user"
                ? "ml-auto bg-[#0F1B2D] text-white"
                : "bg-[#F6F8FB] text-gray-700"
            }`}
          >
            <p>{message.text}</p>
            {message.guidance ? (
              <p className="mt-2 text-[11px] italic text-gray-400">
                Guidance only — confirm final requirements with your case team.
              </p>
            ) : null}
            {message.links?.length ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {message.links.map((link) => (
                  <a
                    key={`${link.label}-${link.href}`}
                    href={link.href}
                    target={link.href.startsWith("http") ? "_blank" : undefined}
                    rel={link.href.startsWith("http") ? "noreferrer" : undefined}
                    className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#0F1B2D] ring-1 ring-gray-200 hover:ring-[#C6A96A]"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div className="border-t border-gray-100 px-3 py-2">
        {suggestions.length > 0 ? (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {suggestions.slice(0, 4).map((question) => (
              <button
                key={question}
                type="button"
                onClick={() => send(question)}
                className="rounded-full bg-[#F6F8FB] px-2.5 py-1 text-[11px] font-medium text-gray-600 hover:bg-gray-200"
              >
                {question}
              </button>
            ))}
          </div>
        ) : null}
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Type your question…"
            aria-label="Ask a question"
            className="min-w-0 flex-1 rounded-lg border-gray-300 text-base focus:border-[#C6A96A] focus:ring-[#C6A96A] sm:text-sm"
          />
          <button
            type="submit"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#C6A96A] text-white hover:bg-[#B8954F]"
            aria-label="Send"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
