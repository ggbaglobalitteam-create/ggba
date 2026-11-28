import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { parseTutorialForm, slugify, videoExtension, videoFileError } from "@/lib/tutorialApi";
import {
  parseYouTubeId,
  toTutorialVideo,
  tutorialPatchSchema,
  youtubeThumbnail,
} from "@/lib/tutorialValidation";
import { prisma } from "@/lib/prisma";
import { uploadToSupabaseS3 } from "@/lib/storage/supabaseS3";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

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

  const existing = await prisma.tutorialVideo.findUnique({ where: { id: params.id } });
  if (!existing) return jsonError(404, "Tutorial not found", "TUTORIAL_NOT_FOUND");

  const contentType = request.headers.get("content-type") ?? "";
  let patch: Record<string, unknown>;
  let file: File | null = null;
  let youtubeUrl: string | undefined;

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData().catch(() => null);
    if (!form) return jsonError(400, "Expected a multipart form upload", "INVALID_BODY");
    const parsedForm = parseTutorialForm(form);
    const parsed = tutorialPatchSchema.safeParse(parsedForm.data);
    if (!parsed.success) {
      return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid tutorial details", "INVALID_BODY");
    }
    patch = parsed.data as Record<string, unknown>;
    file = parsedForm.file;
    youtubeUrl = parsedForm.youtubeUrl || undefined;
  } else {
    const body = await request.json().catch(() => null);
    const parsed = tutorialPatchSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid update", "INVALID_BODY");
    }
    // Zod defaults must not overwrite fields the admin did not send (e.g. publish toggle).
    patch = {};
    for (const key of [
      "title",
      "description",
      "roles",
      "placements",
      "chapters",
      "durationMinutes",
      "sortOrder",
      "isPublished",
    ] as const) {
      if (body && Object.prototype.hasOwnProperty.call(body, key)) {
        patch[key] = (parsed.data as Record<string, unknown>)[key];
      }
    }
    const rawYoutubeUrl = (body as { youtubeUrl?: unknown } | null)?.youtubeUrl;
    youtubeUrl = typeof rawYoutubeUrl === "string" && rawYoutubeUrl.trim() ? rawYoutubeUrl.trim() : undefined;
  }

  const nextYoutubeId = youtubeUrl ? parseYouTubeId(youtubeUrl) : undefined;
  if (youtubeUrl && !nextYoutubeId) {
    return jsonError(400, "Enter a valid YouTube URL", "INVALID_YOUTUBE_URL");
  }
  if (file && nextYoutubeId) {
    return jsonError(400, "Choose either a video file or a YouTube URL", "CONFLICTING_SOURCES");
  }

  const data: Record<string, unknown> = {};
  for (const key of [
    "title",
    "description",
    "roles",
    "placements",
    "chapters",
    "durationMinutes",
    "sortOrder",
    "isPublished",
  ] as const) {
    if (patch[key] !== undefined) data[key] = patch[key];
  }

  if (file) {
    const fileError = videoFileError(file);
    if (fileError) return jsonError(400, fileError, "INVALID_FILE");

    const objectPath = `tutorials/${slugify(String(patch.title ?? existing.title))}-${Date.now()}.${videoExtension(file.name)}`;
    try {
      const uploaded = await uploadToSupabaseS3({ objectPath, file });
      if (!uploaded.publicUrl) {
        return jsonError(
          502,
          "Storage is not configured with a public base URL (SUPABASE_URL missing)",
          "STORAGE_URL_MISSING"
        );
      }
      data.videoUrl = uploaded.publicUrl;
      data.youtubeId = null;
      data.thumbnailUrl = null;
    } catch (error) {
      console.error("[admin/tutorials] upload failed", error);
      return jsonError(502, error instanceof Error ? error.message : "Upload failed", "UPLOAD_FAILED");
    }
  } else if (nextYoutubeId) {
    data.youtubeId = nextYoutubeId;
    data.thumbnailUrl = youtubeThumbnail(nextYoutubeId);
    data.videoUrl = null;
  }

  const item = await prisma.tutorialVideo.update({
    where: { id: params.id },
    data: data as Prisma.TutorialVideoUpdateInput,
  });
  return NextResponse.json({ item: toTutorialVideo(item) });
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const existing = await prisma.tutorialVideo.findUnique({ where: { id: params.id } });
  if (!existing) return jsonError(404, "Tutorial not found", "TUTORIAL_NOT_FOUND");

  await prisma.tutorialVideo.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
