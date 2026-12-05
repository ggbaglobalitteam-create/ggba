import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { uploadToSupabaseS3 } from "@/lib/storage/supabaseS3";

const organization = z.object({
  id: z.string().optional(),
  kind: z.enum(["INSTITUTION", "PARTNER"]),
  name: z.string().trim().min(1).max(150),
  country: z.string().trim().min(1).max(100),
  description: z.string().trim().max(3000).nullable(),
  website: z.string().url().refine((value) => /^https?:\/\//i.test(value)).nullable(),
  published: z.boolean(),
});
const membership = z.object({
  id: z.string().min(1), email: z.string().email(), remove: z.boolean().default(false),
});

async function isAdmin() {
  return getSessionRole(await requireSession()) === "ADMIN";
}

export async function GET() {
  if (!(await isAdmin())) return jsonError(403, "Forbidden");
  const items = await prisma.organization.findMany({
    include: { members: { include: { user: { select: { email: true } } } } },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return jsonError(403, "Forbidden");
  const form = await request.formData().catch(() => null);
  if (!form) return jsonError(400, "Invalid organization.");
  const parsed = organization.safeParse({
    id: form.get("id") || undefined,
    kind: form.get("kind"), name: form.get("name"), country: form.get("country"),
    description: form.get("description") || null, website: form.get("website") || null,
    published: form.get("published") === "on",
  });
  if (!parsed.success) return jsonError(400, "Enter a name, country, and valid website.");
  const { id, ...data } = parsed.data;
  const existing = id ? await prisma.organization.findUnique({ where: { id } }) : null;
  if (id && !existing) return jsonError(404, "Organization not found.");
  if (existing && existing.kind !== data.kind) return jsonError(409, "Organization type is fixed after creation.");
  const file = form.get("image");
  let imageUrl: string | undefined;
  if (file instanceof File && file.size) {
    const extension = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[file.type];
    if (!extension || file.size > 2_000_000) return jsonError(400, "Choose a PNG, JPEG, or WebP image under 2 MB.");
    try {
      const upload = await uploadToSupabaseS3({ objectPath: `organizations/${crypto.randomUUID()}.${extension}`, file });
      imageUrl = upload.publicUrl ?? undefined;
      if (!imageUrl) return jsonError(503, "Public image storage is not configured.");
    } catch {
      return jsonError(503, "Could not upload the organization image.");
    }
  }
  const item = id
    ? await prisma.organization.update({ where: { id }, data: { ...data, imageUrl } })
    : await prisma.organization.create({ data: { ...data, imageUrl } });
  return NextResponse.json(item);
}

export async function PATCH(request: Request) {
  if (!(await isAdmin())) return jsonError(403, "Forbidden");
  const parsed = membership.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Enter a valid organization and account email.");
  const { id, email, remove } = parsed.data;
  const [item, user] = await Promise.all([
    prisma.organization.findFirst({ where: { id, kind: "INSTITUTION" }, select: { id: true } }),
    prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true, emailVerified: true, suspended: true } }),
  ]);
  if (!item || !user || (!remove && (!user.emailVerified || user.suspended))) {
    return jsonError(404, "Institution or eligible verified account not found.");
  }
  const key = { organizationId: id, userId: user.id };
  if (remove) await prisma.organizationMember.deleteMany({ where: key });
  else await prisma.organizationMember.upsert({ where: { organizationId_userId: key }, create: key, update: {} });
  return NextResponse.json({ ok: true });
}
