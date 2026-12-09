-- CreateEnum
CREATE TYPE "PartnerTier" AS ENUM ('ASSOCIATE', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM');

-- CreateEnum
CREATE TYPE "PartnerRewardKind" AS ENUM ('FAST_TRACK', 'MOCK_INTERVIEW', 'SPONSORED_ADS');

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "partnerCouponAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "partnerCouponApplicationId" TEXT,
ADD COLUMN     "partnerCouponDiscount" DECIMAL(12,2);

-- CreateTable
CREATE TABLE "PartnerMembership" (
    "agentId" TEXT NOT NULL,
    "tier" "PartnerTier" NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "paidCoupons" INTEGER NOT NULL,
    "bonusCoupons" INTEGER NOT NULL DEFAULT 0,
    "couponsUsed" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PartnerMembership_pkey" PRIMARY KEY ("agentId")
);

-- CreateTable
CREATE TABLE "PartnerOrder" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "tier" "PartnerTier" NOT NULL,
    "amountUsd" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "confirmedBy" TEXT,
    "paymentReference" TEXT,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "PartnerOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartnerXp" (
    "applicationId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PartnerXp_pkey" PRIMARY KEY ("applicationId")
);

-- CreateTable
CREATE TABLE "PartnerReward" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "kind" "PartnerRewardKind" NOT NULL,
    "points" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fulfilledAt" TIMESTAMP(3),

    CONSTRAINT "PartnerReward_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PartnerOrder_paymentReference_key" ON "PartnerOrder"("paymentReference");

-- CreateIndex
CREATE INDEX "PartnerOrder_agentId_createdAt_idx" ON "PartnerOrder"("agentId", "createdAt");

-- CreateIndex
CREATE INDEX "PartnerXp_agentId_idx" ON "PartnerXp"("agentId");

-- CreateIndex
CREATE INDEX "PartnerReward_agentId_createdAt_idx" ON "PartnerReward"("agentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_partnerCouponApplicationId_key" ON "Payment"("partnerCouponApplicationId");

-- AddForeignKey
ALTER TABLE "PartnerMembership" ADD CONSTRAINT "PartnerMembership_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerOrder" ADD CONSTRAINT "PartnerOrder_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerXp" ADD CONSTRAINT "PartnerXp_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerReward" ADD CONSTRAINT "PartnerReward_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
