import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canApplyWhatsAppStatus } from "@/lib/whatsapp/policy";

function matches(actual: string, expected: string) {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token || params.get("hub.mode") !== "subscribe" || !matches(params.get("hub.verify_token") ?? "", token)) {
    return new Response(null, { status: 403 });
  }
  return new Response(params.get("hub.challenge") ?? "");
}

const change = z.object({
  field: z.literal("messages"),
  value: z.object({
    metadata: z.object({ phone_number_id: z.string() }),
    statuses: z.array(z.object({
      id: z.string(), status: z.enum(["sent", "delivered", "read", "failed"]),
      biz_opaque_callback_data: z.string().optional(),
    })).optional(),
    messages: z.array(z.object({
      id: z.string(), from: z.string().regex(/^[1-9]\d{7,14}$/),
      text: z.object({ body: z.string() }).optional(),
    })).optional(),
  }),
});

export async function POST(request: NextRequest) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  const account = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
  const sender = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!secret || !account || !sender) return new Response(null, { status: 503 });
  const body = Buffer.from(await request.arrayBuffer());
  const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  if (!matches(request.headers.get("x-hub-signature-256") ?? "", signature)) {
    return new Response(null, { status: 403 });
  }

  const payload = z.object({
    object: z.literal("whatsapp_business_account"),
    entry: z.array(z.object({ id: z.string(), changes: z.array(z.unknown()) })),
  }).safeParse(JSON.parse(body.toString("utf8")));
  if (!payload.success) return new Response(null, { status: 400 });

  for (const entry of payload.data.entry) {
    if (entry.id !== account) continue;
    for (const raw of entry.changes) {
      const parsed = change.safeParse(raw);
      if (!parsed.success || parsed.data.value.metadata.phone_number_id !== sender) continue;
      const { statuses, messages } = parsed.data.value;
      for (const event of statuses ?? []) {
        for (let attempt = 0; attempt < 6; attempt++) {
          const row = await prisma.whatsAppMessageLog.findFirst({
            where: {
              direction: "OUTBOUND",
              OR: [
                { providerMessageId: event.id },
                ...(event.biz_opaque_callback_data ? [{
                  id: event.biz_opaque_callback_data, providerMessageId: null, dedupeKey: { not: null },
                }] : []),
              ],
            },
          });
          const status = event.status.toUpperCase();
          if (!row || !canApplyWhatsAppStatus(row.status, status)) break;
          const updated = await prisma.whatsAppMessageLog.updateMany({
            where: { id: row.id, status: row.status },
            data: { status, providerMessageId: event.id },
          });
          if (updated.count) break;
        }
      }
      for (const inbound of messages ?? []) {
        if (!/^stop$/i.test(inbound.text?.body.trim() ?? "")) continue;
        await prisma.$transaction([
          prisma.whatsAppMessageLog.createMany({
            data: [{
              direction: "INBOUND", providerMessageId: inbound.id,
              recipientPhone: inbound.from, status: "OPT_OUT",
            }],
            skipDuplicates: true,
          }),
          prisma.whatsAppConsent.updateMany({
            where: { phone: inbound.from, granted: true },
            data: { granted: false },
          }),
        ]);
      }
    }
  }
  return NextResponse.json({ ok: true });
}
