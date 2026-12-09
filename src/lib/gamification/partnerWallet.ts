import type { Prisma } from "@prisma/client";

import { CLEAN_FILE_XP, COUPON_USD, hasCompleteDocuments, isPartnerApplication } from "./tiers";
import { getVisaConfigKey, VISA_CONFIGS } from "@/lib/visaConfig";
import { normalizeVisaConfig, parseVisaKey } from "@/lib/visaConfigSchema";
import { isFormSubmitted } from "@/lib/reminders/rules";

export async function lockPartnerWallet(tx: Prisma.TransactionClient, agentId: string) {
  await tx.$queryRaw`SELECT id FROM "Agent" WHERE id = ${agentId} FOR NO KEY UPDATE`;
}

export async function getXpBalance(tx: Prisma.TransactionClient, agentId: string) {
  const [earned, spent] = await Promise.all([
    tx.partnerXp.aggregate({ where: { agentId }, _sum: { points: true } }),
    tx.partnerReward.aggregate({ where: { agentId }, _sum: { points: true } }),
  ]);
  return (earned._sum.points ?? 0) - (spent._sum.points ?? 0);
}

export async function awardCleanFileXp(tx: Prisma.TransactionClient, applicationId: string) {
  const app = await tx.application.findUnique({
    where: { id: applicationId },
    select: {
      agentId: true, destinationCountry: true, purpose: true, visaConfigKey: true, formData: true, status: true,
      documents: { select: { documentId: true, fileUrl: true, status: true } },
      agent: { select: { status: true } },
    },
  });
  if (!app?.agentId || app.agent?.status !== "APPROVED" || app.status === "REJECTED" ||
      !isFormSubmitted(app.formData) || !isPartnerApplication(app.destinationCountry, app.purpose)) return;

  const purpose = app.purpose.trim().toLowerCase();
  const key = getVisaConfigKey(purpose.endsWith(" visa") ? purpose : `${purpose} visa`, app.destinationCountry.trim());
  const override = await tx.visaConfigOverride.findUnique({
    where: { configKey: app.visaConfigKey, status: "PUBLISHED" },
    select: { config: true, country: true, purpose: true },
  });
  const configMeta = parseVisaKey(app.visaConfigKey);
  const configCountry = (override?.country ?? configMeta.country).trim();
  const configPurpose = (override?.purpose ?? configMeta.purpose).trim();
  const configPurposeKey = getVisaConfigKey(configPurpose.includes(" ") ? configPurpose : `${configPurpose} Visa`, configCountry);
  const source = override?.config ?? VISA_CONFIGS[app.visaConfigKey];
  if (configPurposeKey !== key || !source) return;
  const config = normalizeVisaConfig(source);
  if (!hasCompleteDocuments(config.documentsRequired, app.documents)) return;

  await tx.partnerXp.createMany({
    data: [{ applicationId, agentId: app.agentId, points: CLEAN_FILE_XP }],
    skipDuplicates: true,
  });
}

export async function reserveCoupon(tx: Prisma.TransactionClient, agentId: string, applicationId: string) {
  await lockPartnerWallet(tx, agentId);
  const agent = await tx.agent.findUnique({
    where: { id: agentId },
    select: { status: true, partnerMembership: true },
  });
  if (agent?.status !== "APPROVED") return;
  const membership = agent.partnerMembership;
  const now = new Date();
  if (!membership || membership.expiresAt <= now ||
      membership.couponsUsed >= membership.paidCoupons + membership.bonusCoupons) return;
  await tx.partnerMembership.update({ where: { agentId }, data: { couponsUsed: { increment: 1 } } });
  await tx.application.update({ where: { id: applicationId }, data: { partnerCouponAt: now } });
}

export function couponDiscount(currency: string) {
  if (currency === "USD") return COUPON_USD;
  // GGBA sets the settlement rate used by its EUR payment records.
  const eurPerUsd = Number(process.env.PARTNER_COUPON_EUR_PER_USD);
  if (currency !== "EUR" || !Number.isFinite(eurPerUsd) || eurPerUsd <= 0) return null;
  const amount = Math.round(COUPON_USD * eurPerUsd * 100) / 100;
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}
