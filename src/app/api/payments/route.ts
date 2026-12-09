import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { couponDiscount } from "@/lib/gamification/partnerWallet";

import { prisma } from "@/lib/prisma";
import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { notifyAdminOnEvent } from "@/lib/services/adminNotificationService";
import { notifyAgentOnApplicationEvent } from "@/lib/services/agentNotificationService";

const bodySchema = z.object({
  applicationId: z.string().min(1),
  amount: z.number().positive(),
  currency: z.string().min(1).default("EUR"),
  method: z.string().min(1),
  expectedCouponDiscount: z.number().nonnegative().optional(),
});

export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const role = getSessionRole(session);
  const userId = getSessionUserId(session);
  if (!role || !userId) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

  const raw = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return jsonError(400, "Invalid request body", "VALIDATION_ERROR");

  const app = await prisma.application.findUnique({ where: { id: parsed.data.applicationId } });
  if (!app) return jsonError(404, "Not found", "NOT_FOUND");
  if (role === "APPLICANT" && app.applicantId !== userId) return jsonError(403, "Forbidden", "FORBIDDEN");
  if (role === "AGENT") {
    const agent = await prisma.agent.findUnique({ where: { userId }, select: { id: true } });
    if (!agent || app.agentId !== agent.id) return jsonError(403, "Forbidden", "FORBIDDEN");
  }

  const { amount, currency, method, expectedCouponDiscount } = parsed.data;
  const result = await prisma.$transaction(async (tx) => {
    let discount: number | null = null;
    if (role === "AGENT") {
      await tx.$queryRaw`SELECT id FROM "Application" WHERE id = ${app.id} FOR NO KEY UPDATE`;
      const current = await tx.application.findUniqueOrThrow({ where: { id: app.id }, select: { partnerCouponAt: true } });
      if (current.partnerCouponAt) {
        const priorPayment = await tx.payment.findUnique({ where: { partnerCouponApplicationId: app.id } });
        if (!priorPayment) {
          discount = couponDiscount(currency);
          if (discount === null) return jsonError(409, "GGBA needs to confirm the exchange rate for this coupon before you can record payment.", "COUPON_RATE_UNAVAILABLE");
          if (expectedCouponDiscount !== undefined && expectedCouponDiscount !== discount) {
            return jsonError(409, "The coupon amount changed. Reload the payment page to review the total.", "COUPON_AMOUNT_CHANGED");
          }
          if (amount < discount) return jsonError(400, "The selected services total must cover the coupon value.", "TOTAL_BELOW_COUPON");
        } else if (expectedCouponDiscount) {
          const originalAmount = priorPayment.amount.plus(priorPayment.partnerCouponDiscount ?? 0);
          if (method === priorPayment.method && currency === priorPayment.currency && originalAmount.eq(amount) &&
              priorPayment.partnerCouponDiscount?.eq(expectedCouponDiscount)) {
            return NextResponse.json(priorPayment);
          }
          return jsonError(409, "The coupon has already been used. Reload the payment page.", "COUPON_USED");
        }
      } else if (expectedCouponDiscount) {
        return jsonError(409, "A partner coupon is no longer available for this application.", "COUPON_UNAVAILABLE");
      }
    }
    return tx.payment.create({
      data: {
        applicationId: app.id,
        amount: new Prisma.Decimal(amount).minus(discount ?? 0),
        currency,
        method,
        status: "PENDING",
        partnerCouponApplicationId: discount === null ? null : app.id,
        partnerCouponDiscount: discount,
      },
    });
  });
  if (result instanceof Response) return result;
  const created = result;
  const paymentAmount = created.amount.toFixed(2);

  notifyAdminOnEvent({
    eventType: "PAYMENT_RECEIVED",
    title: `Payment Received: ${created.currency} ${paymentAmount} for App #${parsed.data.applicationId.slice(-8)}`,
    body: `A payment of ${created.currency} ${paymentAmount} via ${parsed.data.method} was initiated for application ${parsed.data.applicationId}.`,
    applicationId: parsed.data.applicationId,
    actionUrl: "/portal/admin/payments",
    actionText: "Inspect Payment →",
    metadata: {
      applicationId: parsed.data.applicationId,
      amount: `${created.currency} ${paymentAmount}`,
      method: parsed.data.method,
    },
  }).catch((err) => console.error("Admin notification error on payment:", err));

  if (app.agentId) {
    notifyAgentOnApplicationEvent({
      applicationId: parsed.data.applicationId,
      title: "Application Payment Recorded",
      summary: `Payment of ${created.currency} ${paymentAmount} via ${parsed.data.method} was initiated.`,
      notificationType: "SYSTEM",
      portalPath: `/portal/agent/applicants/${parsed.data.applicationId}`,
    }).catch((err) => console.error("Agent payment notification error:", err));
  }

  return NextResponse.json(created, { status: 201 });
}

export async function GET(req: Request) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search") || "";

  const items = await prisma.payment.findMany({
    where: search
      ? {
          OR: [
            { id: { contains: search, mode: "insensitive" } },
            { transactionId: { contains: search, mode: "insensitive" } },
            { applicationId: { contains: search, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      application: {
        select: {
          id: true,
          applicant: { select: { email: true, firstName: true, lastName: true } },
        },
      },
    },
  });

  return NextResponse.json({ items });
}
