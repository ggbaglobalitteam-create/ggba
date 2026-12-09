import React from "react";
import { Medal, ShieldCheck, Sparkles } from "lucide-react";

import { tierByKey, type TierKey } from "@/lib/gamification/tiers";

const styles: Record<TierKey, { className: string; icon: React.ReactNode }> = {
  ASSOCIATE: {
    className: "bg-gray-100 text-gray-600 border-gray-200",
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
  },
  BRONZE: {
    className: "bg-orange-50 text-orange-800 border-orange-200",
    icon: <Medal className="h-3.5 w-3.5" />,
  },
  SILVER: {
    className: "bg-gray-100 text-gray-600 border-gray-200",
    icon: <Medal className="h-3.5 w-3.5" />,
  },
  GOLD: {
    className: "bg-[#FBF3E2] text-[#8A6B22] border-[#EBD9AF]",
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
  },
  PLATINUM: {
    className: "bg-[#EEF2F7] text-[#0F1B2D] border-[#D3DCE8]",
    icon: <Sparkles className="h-3.5 w-3.5" />,
  },
};

export function TierBadge({ tier, className = "" }: { tier: TierKey; className?: string }) {
  const definition = tierByKey(tier);
  const style = styles[tier];
  if (!definition) return null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${style.className} ${className}`}
    >
      {style.icon}
      {definition.label}
    </span>
  );
}
