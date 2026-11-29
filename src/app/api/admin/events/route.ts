import { NextRequest, NextResponse } from "next/server";

import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import {
  eventCreateSchema,
  eventImageError,
  imageExtension,
  parseEventForm,
  slugifyEventTitle,
  toGlobalEvent,
} from "@/lib/globalEvents";
import { prisma } from "@/lib/prisma";
import { ensureGlobalEventTable, listGlobalEvents } from "@/lib/server/globalEventsStore";
import { uploadToSupabaseS3 } from "@/lib/storage/supabaseS3";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  try {
    const items = await listGlobalEvents();
    return NextResponse.json({ items });
  } catch (error) {
    console.error("[admin/events] failed to list events", error);
    return jsonError(500, "Could not load events. Check the database connection.", "EVENTS_UNAVAILABLE");
  }
}

export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  await ensureGlobalEventTable();

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "Expected a multipart form upload", "INVALID_BODY");
  }

  const { data, file } = parseEventForm(form);
  const parsed = eventCreateSchema.safeParse(data);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid event details", "INVALID_BODY");
  }

  let imageUrl: string | null = null;
  if (file) {
    const fileError = eventImageError(file);
    if (fileError) return jsonError(400, fileError, "INVALID_IMAGE");

    const objectPath = `events/${slugifyEventTitle(parsed.data.title)}-${Date.now()}.${imageExtension(file.name)}`;
    try {
      const uploaded = await uploadToSupabaseS3({ objectPath, file });
      if (!uploaded.publicUrl) {
        return jsonError(
          502,
          "Storage is not configured with a public base URL (SUPABASE_URL missing)",
          "STORAGE_URL_MISSING"
        );
      }
      imageUrl = uploaded.publicUrl;
    } catch (error) {
      console.error("[admin/events] image upload failed", error);
      return jsonError(502, error instanceof Error ? error.message : "Upload failed", "UPLOAD_FAILED");
    }
  }

  const startsAt = parsed.data.startsAt ? new Date(parsed.data.startsAt) : null;
  const endsAt = parsed.data.endsAt ? new Date(parsed.data.endsAt) : null;

  const item = await prisma.globalEvent.create({
    data: {
      title: parsed.data.title,
      description: parsed.data.description || null,
      location: parsed.data.location || null,
      country: parsed.data.country || null,
      startsAt,
      endsAt,
      linkUrl: parsed.data.linkUrl || null,
      sortOrder: parsed.data.sortOrder,
      isPublished: parsed.data.isPublished,
      imageUrl,
      uploadedBy: getSessionUserId(session),
    },
  });

  return NextResponse.json({ item: toGlobalEvent(item) }, { status: 201 });
}
