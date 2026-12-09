export const PARTNER_TIERS = [
  {
    key: "ASSOCIATE", label: "Verified Associate", fee: 100,
    perks: ["48-hour portal ticket reply", "Official Telegram intake updates", "Country document checklists", "Monthly online intake and job quota webinars", "Virtual campus and employer video library"],
  },
  {
    key: "BRONZE", label: "Bronze Partner", fee: 300,
    perks: ["24-hour email and portal chat reply", "Document pre-check before submission", "Quarterly online open days with your students or workers", "30% off shared expo booths"],
  },
  {
    key: "SILVER", label: "Silver Partner", fee: 500,
    perks: ["Same-day WhatsApp coordinator", "2 Fast-Track passes per quarter", "3 mock visa or job interviews per month", "VIP pass to GGBA regional roadshows", "One custom webinar with GGBA staff"],
  },
  {
    key: "GOLD", label: "Gold Partner", fee: 700,
    perks: ["Dedicated account manager", "24-hour express file check", "5 Fast-Track passes per quarter", "10 mock interviews per month", "Co-host a local admissions or hiring event", "50% off hotel and local travel for the Minsk or Tbilisi tour"],
  },
  {
    key: "PLATINUM", label: "Platinum Partner", fee: 900,
    perks: ["Direct executive WhatsApp with a reply in under one hour", "Unlimited Fast-Track processing", "Free airport pickup and local SIM for arrivals", "5-day familiarization trip to Minsk and Tbilisi with flights and hotel covered after 60 applications", "Speaker seat at GGBA events"],
  },
] as const;

export type TierKey = (typeof PARTNER_TIERS)[number]["key"];

export const COUPON_USD = 10;
export const CLEAN_FILE_XP = 10;
export const REWARDS = {
  FAST_TRACK: { label: "Fast-Track Pass", xp: 50 },
  MOCK_INTERVIEW: { label: "Mock Interview", xp: 100 },
  SPONSORED_ADS: { label: "Sponsored Social Media Ads", xp: 250 },
} as const;

export function tierByKey(key: string) {
  return PARTNER_TIERS.find((tier) => tier.key === key);
}

export function isPartnerApplication(country: string, purpose: string) {
  return /^(georgia|belarus)$/i.test(country.trim()) && /^(student|work)( visa)?$/i.test(purpose.trim());
}

export function hasCompleteDocuments(
  checklist: readonly { id: string; required: boolean }[],
  documents: readonly { documentId: string; fileUrl: string | null; status: string }[],
) {
  const uploaded = new Set(documents.filter((doc) =>
    doc.fileUrl && (doc.status === "UPLOADED" || doc.status === "VERIFIED")
  ).map((doc) => doc.documentId));
  return checklist.every((item) => !item.required || uploaded.has(item.id));
}

export function membershipQuote(
  tier: (typeof PARTNER_TIERS)[number],
  current: { tier: TierKey; expiresAt: Date; couponsUsed: number; paidCoupons: number } | null,
  now: Date,
) {
  const active = current && current.expiresAt > now;
  const currentFee = current ? tierByKey(current.tier)!.fee : 0;
  if (active && tier.fee <= currentFee) return null;
  const amount = active ? tier.fee - currentFee : tier.fee;
  const expiry = new Date(now);
  expiry.setUTCFullYear(expiry.getUTCFullYear() + 1);
  return {
    amount,
    paidCoupons: amount / COUPON_USD,
    bonusCoupons: current && !active && current.couponsUsed >= current.paidCoupons ? 5 : 0,
    expiresAt: active ? current.expiresAt : expiry,
    upgrade: Boolean(active),
  };
}
