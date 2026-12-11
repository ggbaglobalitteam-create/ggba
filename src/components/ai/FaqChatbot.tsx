"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";

import { Modal } from "@/components/portal/Modal";
import { isPortalShellRoute } from "@/lib/portalRoutes";
import AssistantPanel from "./AssistantPanel";
import { useFaqEntries } from "./useFaqEntries";

export default function FaqChatbot() {
  const pathname = usePathname();
  if (pathname === "/portal" || isPortalShellRoute(pathname)) return null;
  return <PublicAssistant />;
}

function PublicAssistant() {
  const [open, setOpen] = useState(false);
  const { entries, suggestions } = useFaqEntries({ publicOnly: true });

  return (
    <>
      <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-40">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="public-assistant-launcher group relative grid h-14 w-14 place-items-center rounded-full border-2 border-ggba-navy bg-ggba-gold text-ggba-navy shadow-lg transition-colors hover:bg-[#E9CC8D]"
          aria-label="Chat with GGBA"
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <MessageCircle aria-hidden="true" className="size-7" />
          <span aria-hidden="true"
            className="pointer-events-none invisible absolute right-full top-1/2 mr-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-ggba-navy px-2.5 py-1.5 text-sm font-semibold text-white shadow group-hover:visible group-focus-visible:visible">
            Need help?
          </span>
        </button>
      </div>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="GGBA Assistant" bodyClassName="!p-0">
        <AssistantPanel entries={entries} suggestions={suggestions} />
      </Modal>
    </>
  );
}
