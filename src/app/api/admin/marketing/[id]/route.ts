import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";

export const dynamic = "force-dynamic";

const patchSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    category: z.enum(["BROCHURE", "FLYER", "SOCIAL", "PRESENTATION", "OTHER"]).optional(),
    country: z.string().trim().max(80).nullable().optional(),
    isPublished: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "Nothing to update" });

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid update", "INVALID_BODY");
  }

  const existing = await prisma.marketingAsset.findUnique({ where: { id: params.id } });
  if (!existing) return jsonError(404, "Asset not found", "ASSET_NOT_FOUND");

  const asset = await prisma.marketingAsset.update({
    where: { id: params.id },
    data: parsed.data,
  });
  return NextResponse.json({ asset });
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const existing = await prisma.marketingAsset.findUnique({ where: { id: params.id } });
  if (!existing) return jsonError(404, "Asset not found", "ASSET_NOT_FOUND");

  await prisma.marketingAsset.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
