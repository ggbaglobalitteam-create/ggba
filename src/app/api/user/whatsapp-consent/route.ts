import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { prisma } from "@/lib/prisma";
import { normalizeWhatsAppPhone } from "@/lib/whatsapp/policy";

const preferences = z.object({ utility: z.boolean(), marketing: z.boolean() });

async function currentContact() {
  const id = getSessionUserId(await requireSession());
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id }, select: { phone: true } });
  return { id, phone: normalizeWhatsAppPhone(user?.phone) };
}

export async function GET() {
  const contact = await currentContact();
  if (!contact) return jsonError(401, "Unauthorized");
  const rows = contact.phone ? await prisma.whatsAppConsent.findMany({
    where: { userId: contact.id, phone: contact.phone, granted: true },
  }) : [];
  return NextResponse.json({
    available: Boolean(contact.phone),
    utility: rows.some((row) => row.purpose === "UTILITY"),
    marketing: rows.some((row) => row.purpose === "MARKETING"),
  });
}

export async function PUT(request: Request) {
  const contact = await currentContact();
  if (!contact) return jsonError(401, "Unauthorized");
  const phone = contact.phone;
  if (!phone) return jsonError(400, "Save a phone number with its country code first.");
  const parsed = preferences.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid preferences");
  await prisma.$transaction(Object.entries(parsed.data).map(([key, granted]) => {
    const purpose = key.toUpperCase();
    return prisma.whatsAppConsent.upsert({
      where: { userId_phone_purpose: { userId: contact.id, phone, purpose } },
      create: { userId: contact.id, phone, purpose, granted },
      update: { granted },
    });
  }));
  return NextResponse.json(parsed.data);
}
