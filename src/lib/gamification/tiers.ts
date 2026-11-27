export const TIER_KEYS = ["SILVER", "GOLD", "PLATINUM"] as const;
export type TierKey = (typeof TIER_KEYS)[number];

export type TierDefinition = {
  key: TierKey;
  label: string;
  /** Minimum number of approved applications. */
  minApproved: number;
  /** Minimum approval rate (approved / submitted), 0–1. */
  minConversion: number;
  perks: string[];
};

/**
 * Single source of truth for tier thresholds. Business can tune these numbers
 * without touching the UI; everything else is derived.
 */
export const TIER_THRESHOLDS: TierDefinition[] = [
  {
    key: "SILVER",
    label: "Silver Partner",
    minApproved: 0,
    minConversion: 0,
    perks: [
      "Access to the partner portal and marketing vault",
      "Standard processing updates",
    ],
  },
  {
    key: "GOLD",
    label: "Gold Partner",
    minApproved: 5,
    minConversion: 0.5,
    perks: [
      "Priority document review queue",
      "Featured partner listing on the public site",
      "Quarterly performance report",
    ],
  },
  {
    key: "PLATINUM",
    label: "Platinum Partner",
    minApproved: 10,
    minConversion: 0.75,
    perks: [
      "Dedicated account manager",
      "Fast-track consular filing",
      "Co-branded marketing material",
      "Invitation to GGBA partner events",
    ],
  },
];

export const TIER_ORDER: TierKey[] = ["SILVER", "GOLD", "PLATINUM"];

export type TierStats = {
  submitted: number;
  approved: number;
  conversionRate: number;
};

export type TierResult = {
  tier: TierDefinition;
  next: TierDefinition | null;
  stats: TierStats;
  /** 0–1 progress toward the next tier (1 when already at the top tier). */
  progress: number;
  missing: {
    approved: number;
    conversionPoints: number;
  };
};

export function computeConversionRate(approved: number, submitted: number): number {
  if (submitted <= 0) return 0;
  return approved / submitted;
}

export function computeTier(input: { submitted: number; approved: number }): TierResult {
  const submitted = Math.max(0, Math.floor(input.submitted));
  const approved = Math.max(0, Math.min(Math.floor(input.approved), submitted));
  const conversionRate = computeConversionRate(approved, submitted);
  const stats: TierStats = { submitted, approved, conversionRate };

  let current = TIER_THRESHOLDS[0];
  for (const definition of TIER_THRESHOLDS) {
    if (approved >= definition.minApproved && conversionRate >= definition.minConversion) {
      current = definition;
    }
  }

  const currentIndex = TIER_THRESHOLDS.findIndex((definition) => definition.key === current.key);
  const next = TIER_THRESHOLDS[currentIndex + 1] ?? null;

  if (!next) {
    return {
      tier: current,
      next: null,
      stats,
      progress: 1,
      missing: { approved: 0, conversionPoints: 0 },
    };
  }

  const approvedProgress = next.minApproved > 0 ? approved / next.minApproved : 1;
  const conversionProgress =
    next.minConversion > 0 ? conversionRate / next.minConversion : 1;

  return {
    tier: current,
    next,
    stats,
    progress: Math.max(0, Math.min(1, Math.min(approvedProgress, conversionProgress))),
    missing: {
      approved: Math.max(0, next.minApproved - approved),
      conversionPoints: Math.max(
        0,
        Math.ceil((next.minConversion - conversionRate) * 100)
      ),
    },
  };
}

export function tierByKey(key: string): TierDefinition | null {
  return TIER_THRESHOLDS.find((definition) => definition.key === key) ?? null;
}
