"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";

import { whatsappSupportUrl } from "@/lib/whatsapp/policy";
import AssistantPanel from "./AssistantPanel";
import { useFaqEntries } from "./useFaqEntries";

/** Public-site entry point. Portal pages use PortalAiAssistant instead. */
export default function FaqChatbot() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { entries, suggestions } = useFaqEntries({ publicOnly: true });

  const isPortal = Boolean(pathname?.startsWith("/portal") || pathname?.startsWith("/certificate"));
  if (isPortal) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && pathname === "/" && (
        <a className="rounded-xl bg-[#0F1B2D] px-4 py-3 text-white shadow"
          href={whatsappSupportUrl(process.env.NEXT_PUBLIC_WHATSAPP_SUPPORT_NUMBER || "+995555970946") ?? "/pages/contact"}
          target="_blank" rel="noopener noreferrer">WhatsApp support</a>
      )}
      {open ? (
        <AssistantPanel entries={entries} suggestions={suggestions} onClose={() => setOpen(false)} />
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
