"use client";

import React, { useState } from "react";
import { MessageCircle } from "lucide-react";

import AssistantPanel from "./AssistantPanel";
import { useFaqEntries } from "./useFaqEntries";

/** Role-aware assistant drawer mounted once inside the portal shell. */
export default function PortalAiAssistant() {
  const [open, setOpen] = useState(false);
  const { entries, suggestions } = useFaqEntries();

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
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
