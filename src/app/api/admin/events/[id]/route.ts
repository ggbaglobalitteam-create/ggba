import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import {
  eventImageError,
  eventPatchSchema,
  imageExtension,
  parseEventDate,
  parseEventForm,
  slugifyEventTitle,
  toGlobalEvent,
} from "@/lib/globalEvents";
import { prisma } from "@/lib/prisma";
import { ensureGlobalEventTable } from "@/lib/server/globalEventsStore";
import { uploadToSupabaseS3 } from "@/lib/storage/supabaseS3";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PATCH_KEYS = [
  "title",
  "description",
  "location",
  "country",
  "startsAt",
  "endsAt",
  "linkUrl",
  "sortOrder",
  "isPublished",
] as const;

async function requireAdmin() {
  const session = await requireSession();
  if (!session) return { error: jsonError(401, "Unauthorized", "UNAUTHORIZED") };
  if (getSessionRole(session) !== "ADMIN") {
    return { error: jsonError(403, "Forbidden", "FORBIDDEN") };
  }
  return { session };
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  await ensureGlobalEventTable();

  const existing = await prisma.globalEvent.findUnique({ where: { id: params.id } });
  if (!existing) return jsonError(404, "Event not found", "EVENT_NOT_FOUND");

  const contentType = request.headers.get("content-type") ?? "";
  let patch: Record<string, unknown>;
  let file: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData().catch(() => null);
    if (!form) return jsonError(400, "Expected a multipart form upload", "INVALID_BODY");
    const parsedForm = parseEventForm(form);
    const parsed = eventPatchSchema.safeParse(parsedForm.data);
    if (!parsed.success) {
      return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid event details", "INVALID_BODY");
    }
    if (typeof parsedForm.data.title === "string" && parsedForm.data.title.trim().length < 3) {
      return jsonError(400, "Title must be at least 3 characters", "INVALID_BODY");
    }
    patch = parsed.data as Record<string, unknown>;
    file = parsedForm.file;
  } else {
    const body = await request.json().catch(() => null);
    const parsed = eventPatchSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid update", "INVALID_BODY");
    }
    // Zod defaults must not overwrite fields the admin did not send (e.g. publish toggle).
    patch = {};
    for (const key of PATCH_KEYS) {
      if (body && Object.prototype.hasOwnProperty.call(body, key)) {
        patch[key] = (parsed.data as Record<string, unknown>)[key];
      }
    }
    if (Object.keys(patch).length === 0) {
      return jsonError(400, "Nothing to update", "INVALID_BODY");
    }
  }

  const data: Record<string, unknown> = {};
  for (const key of ["title", "description", "location", "country", "linkUrl", "sortOrder", "isPublished"] as const) {
    if (patch[key] !== undefined) data[key] = patch[key];
  }
  if ("startsAt" in patch) data.startsAt = parseEventDate(patch.startsAt);
  if ("endsAt" in patch) data.endsAt = parseEventDate(patch.endsAt);

  if (file) {
    const fileError = eventImageError(file);
    if (fileError) return jsonError(400, fileError, "INVALID_IMAGE");

    const title = String(patch.title ?? existing.title);
    const objectPath = `events/${slugifyEventTitle(title)}-${Date.now()}.${imageExtension(file.name)}`;
    try {
      const uploaded = await uploadToSupabaseS3({ objectPath, file });
      if (!uploaded.publicUrl) {
        return jsonError(
          502,
          "Storage is not configured with a public base URL (SUPABASE_URL missing)",
          "STORAGE_URL_MISSING"
        );
      }
      data.imageUrl = uploaded.publicUrl;
    } catch (error) {
      console.error("[admin/events] image upload failed", error);
      return jsonError(502, error instanceof Error ? error.message : "Upload failed", "UPLOAD_FAILED");
    }
  }

  const item = await prisma.globalEvent.update({
    where: { id: params.id },
    data: data as Prisma.GlobalEventUpdateInput,
  });
  return NextResponse.json({ item: toGlobalEvent(item) });
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  await ensureGlobalEventTable();

  const existing = await prisma.globalEvent.findUnique({ where: { id: params.id } });
  if (!existing) return jsonError(404, "Event not found", "EVENT_NOT_FOUND");

  await prisma.globalEvent.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
