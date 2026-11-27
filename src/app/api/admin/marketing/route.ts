import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { uploadToSupabaseS3 } from "@/lib/storage/supabaseS3";
import {
  getSessionRole,
  getSessionUserId,
  jsonError,
  requireSession,
} from "@/lib/api/routeUtils";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CATEGORIES = ["BROCHURE", "FLYER", "SOCIAL", "PRESENTATION", "OTHER"] as const;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

const metadataSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional(),
  category: z.enum(CATEGORIES),
  country: z.string().trim().max(80).optional(),
  isPublished: z.boolean().optional(),
});

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "asset";
}

function fileExtension(name: string, fallback: string) {
  const match = /\.([a-z0-9]{1,8})$/i.exec(name);
  return match ? match[1].toLowerCase() : fallback;
}

export async function GET() {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const items = await prisma.marketingAsset.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "Expected a multipart form upload", "INVALID_BODY");
  }

  const file = form.get("file");
  if (!(file instanceof File)) return jsonError(400, "A file is required", "FILE_REQUIRED");
  if (file.size === 0) return jsonError(400, "The file is empty", "FILE_EMPTY");
  if (file.size > MAX_FILE_BYTES) {
    return jsonError(413, "Files must be 25 MB or smaller", "FILE_TOO_LARGE");
  }

  const parsed = metadataSchema.safeParse({
    title: String(form.get("title") ?? ""),
    description: form.get("description") ? String(form.get("description")) : undefined,
    category: String(form.get("category") ?? ""),
    country: form.get("country") ? String(form.get("country")) : undefined,
    isPublished: form.get("isPublished") ? String(form.get("isPublished")) === "true" : undefined,
  });
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid asset details", "INVALID_BODY");
  }

  const data = parsed.data;
  const ext = fileExtension(file.name, "bin");
  const objectPath = `marketing/${data.category.toLowerCase()}/${slugify(data.title)}-${Date.now()}.${ext}`;

  let publicUrl: string | null = null;
  try {
    const uploaded = await uploadToSupabaseS3({ objectPath, file });
    publicUrl = uploaded.publicUrl;
  } catch (error) {
    console.error("[admin/marketing] upload failed", error);
    const message = error instanceof Error ? error.message : "Upload failed";
    return jsonError(502, message, "UPLOAD_FAILED");
  }

  if (!publicUrl) {
    return jsonError(
      502,
      "Storage is not configured with a public base URL (SUPABASE_URL missing)",
      "STORAGE_URL_MISSING"
    );
  }

  const asset = await prisma.marketingAsset.create({
    data: {
      title: data.title,
      description: data.description,
      category: data.category,
      country: data.country,
      fileUrl: publicUrl,
      fileType: file.type || ext,
      sizeBytes: file.size,
      isPublished: data.isPublished ?? true,
      uploadedBy: getSessionUserId(session),
    },
  });

  return NextResponse.json({ asset }, { status: 201 });
}
