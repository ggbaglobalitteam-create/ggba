import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { createNotifications, listAdminUserIds } from "@/lib/notifications";
import { isMissingWhatsAppTableError } from "@/lib/whatsapp/client";
import { canApplyWhatsAppStatus } from "@/lib/whatsapp/policy";

function matches(actual: string, expected: string) {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const token = (
    process.env.WHATSAPP_VERIFY_TOKEN ||
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN
  )?.trim();
  if (
    !token ||
    params.get("hub.mode") !== "subscribe" ||
    !matches(params.get("hub.verify_token") ?? "", token)
  ) {
    return new Response(null, { status: 403 });
  }
  return new Response(params.get("hub.challenge") ?? "", {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  });
}

const changeSchema = z.object({
  field: z.literal("messages"),
  value: z.object({
    metadata: z.object({ phone_number_id: z.string() }),
    statuses: z
      .array(
        z.object({
          id: z.string(),
          status: z.enum(["sent", "delivered", "read", "failed"]),
          biz_opaque_callback_data: z.string().optional(),
          errors: z
            .array(z.object({ code: z.number().optional(), title: z.string().optional(), message: z.string().optional() }))
            .optional(),
        })
      )
      .optional(),
    messages: z
      .array(
        z.object({
          id: z.string(),
          from: z.string().regex(/^[1-9]\d{7,14}$/),
          type: z.string().optional(),
          text: z.object({ body: z.string() }).optional(),
        })
      )
      .optional(),
    contacts: z
      .array(
        z.object({
          wa_id: z.string().optional(),
          profile: z.object({ name: z.string().optional() }).optional(),
        })
      )
      .optional(),
  }),
});

export async function POST(request: NextRequest) {
  const secret = process.env.WHATSAPP_APP_SECRET?.trim();
  const account = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim();
  const sender = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();

  const body = Buffer.from(await request.arrayBuffer());
  if (secret) {
    const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
    if (!matches(request.headers.get("x-hub-signature-256") ?? "", signature)) {
      return new Response(null, { status: 403 });
    }
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(body.toString("utf8"));
  } catch {
    return new Response(null, { status: 400 });
  }

  const payload = z
    .object({
      object: z.literal("whatsapp_business_account"),
      entry: z.array(z.object({ id: z.string(), changes: z.array(z.unknown()) })),
    })
    .safeParse(parsedJson);
  if (!payload.success) return new Response(null, { status: 400 });

  for (const entry of payload.data.entry) {
    if (account && entry.id !== account) continue;

    for (const raw of entry.changes) {
      const parsed = changeSchema.safeParse(raw);
      if (!parsed.success) continue;
      if (sender && parsed.data.value.metadata.phone_number_id !== sender) continue;

      const { statuses, messages, contacts } = parsed.data.value;

      // 1. Outbound Delivery Status Updates (monotonic)
      for (const event of statuses ?? []) {
        const nextStatus = event.status.toUpperCase();
        const errText = event.errors?.[0]
          ? `${event.errors[0].code ?? ""} ${event.errors[0].title ?? ""} ${event.errors[0].message ?? ""}`.trim()
          : undefined;

        for (let attempt = 0; attempt < 6; attempt++) {
          try {
            const row = await prisma.whatsAppMessageLog.findFirst({
              where: {
                direction: "OUTBOUND",
                OR: [
                  { providerMessageId: event.id },
                  ...(event.biz_opaque_callback_data
                    ? [{ id: event.biz_opaque_callback_data, providerMessageId: null, dedupeKey: { not: null } }]
                    : []),
                ],
              },
            });
            if (!row || !canApplyWhatsAppStatus(row.status, nextStatus)) break;

            const updated = await prisma.whatsAppMessageLog.updateMany({
              where: { id: row.id, status: row.status },
              data: {
                status: nextStatus,
                providerMessageId: event.id,
                ...(errText ? { error: errText.slice(0, 1000) } : {}),
              },
            });
            if (updated.count) break;
          } catch (err) {
            if (isMissingWhatsAppTableError(err)) break;
            break;
          }
        }
      }

      // 2. Inbound Messages (STOP opt-out + Admin notifications)
      const contactNameMap = new Map<string, string>();
      for (const c of contacts ?? []) {
        if (c.wa_id && c.profile?.name) contactNameMap.set(c.wa_id, c.profile.name);
      }

      for (const inbound of messages ?? []) {
        const textBody = inbound.text?.body?.trim() || `[${inbound.type || "message"} received]`;
        const isStop = /^stop$/i.test(textBody);

        try {
          if (isStop) {
            await prisma.$transaction([
              prisma.whatsAppMessageLog.createMany({
                data: [
                  {
                    direction: "INBOUND",
                    providerMessageId: inbound.id,
                    recipientPhone: inbound.from,
                    messageBody: textBody,
                    status: "OPT_OUT",
                  },
                ],
                skipDuplicates: true,
              }),
              prisma.whatsAppConsent.updateMany({
                where: { phone: inbound.from, granted: true },
                data: { granted: false },
              }),
            ]);
          } else {
            await prisma.whatsAppMessageLog.createMany({
              data: [
                {
                  direction: "INBOUND",
                  providerMessageId: inbound.id,
                  recipientPhone: inbound.from,
                  messageBody: textBody.slice(0, 2000),
                  status: "RECEIVED",
                },
              ],
              skipDuplicates: true,
            });

            const senderLabel = contactNameMap.get(inbound.from) || `+${inbound.from}`;
            const adminIds = await listAdminUserIds(prisma);
            if (adminIds.length > 0) {
              await createNotifications(
                prisma,
                adminIds.map((adminId) => ({
                  userId: adminId,
                  type: "SYSTEM",
                  title: `WhatsApp Reply from ${senderLabel}`,
                  body: textBody.slice(0, 200),
                }))
              );
            }
          }
        } catch (err) {
          if (!isMissingWhatsAppTableError(err)) {
            console.error("[whatsapp-webhook] inbound processing error:", err);
          }
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
