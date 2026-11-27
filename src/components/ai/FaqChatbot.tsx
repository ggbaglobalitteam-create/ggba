"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, Send, X, Sparkles } from "lucide-react";

import { matchFaq, SUGGESTED_QUESTIONS, type FaqLink } from "@/lib/ai/faqKnowledgeBase";
import { track } from "@/lib/analytics/track";

type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  links?: FaqLink[];
};

function uid() {
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function FaqChatbot() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi, I am the GGBA Global assistant. Ask me anything about visas, documents, payments or the portal.",
    },
  ]);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const liveRef = useRef<HTMLDivElement>(null);

  const isPortal = Boolean(pathname?.startsWith("/portal") || pathname?.startsWith("/certificate"));

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [open]);

  if (isPortal) return null;

  const send = (question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;

    setMessages((prev) => [...prev, { id: uid(), role: "user", text: trimmed }]);
    setInput("");

    const match = matchFaq(trimmed);
    if (match) {
      setMessages((prev) => [
        ...prev,
        {
          id: uid(),
          role: "assistant",
          text: match.entry.answer,
          links: match.entry.links,
        },
      ]);
    } else {
      track("chatbot_unanswered", { question: trimmed.slice(0, 120) });
      setMessages((prev) => [
        ...prev,
        {
          id: uid(),
          role: "assistant",
          text: "I could not find a precise answer for that. Our team can help — send a message through the contact page and include your application reference if you have one.",
          links: [{ label: "Contact us", href: "/pages/contact" }],
        },
      ]);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    send(input);
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="GGBA Global assistant"
          aria-modal="false"
          className="flex h-[28rem] w-[22rem] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_16px_48px_-8px_rgba(15,27,45,0.25)] sm:w-[24rem]"
        >
          <div className="flex items-center justify-between bg-[#0F1B2D] px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#C6A96A]" />
              <span className="text-sm font-semibold">GGBA Assistant</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 hover:bg-white/10"
              aria-label="Close assistant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div ref={liveRef} aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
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
                {message.links?.length ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {message.links.map((link) => (
                      <a
                        key={link.href}
                        href={link.href}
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
            <div className="mb-2 flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.slice(0, 4).map((question) => (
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
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Type your question…"
                aria-label="Ask a question"
                className="flex-1 rounded-lg border-gray-300 text-sm focus:border-[#C6A96A] focus:ring-[#C6A96A]"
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
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#0F1B2D] text-white shadow-lg transition hover:bg-[#16304f]"
        aria-label={open ? "Close assistant" : "Open GGBA assistant"}
      >
        <MessageCircle className="h-5 w-5" />
      </button>
    </div>
  );
}
