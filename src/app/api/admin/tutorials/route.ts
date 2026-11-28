import { NextRequest, NextResponse } from "next/server";

import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { parseTutorialForm, slugify, videoExtension, videoFileError } from "@/lib/tutorialApi";
import {
  parseYouTubeId,
  toTutorialVideo,
  tutorialCreateSchema,
  youtubeThumbnail,
} from "@/lib/tutorialValidation";
import { prisma } from "@/lib/prisma";
import { uploadToSupabaseS3 } from "@/lib/storage/supabaseS3";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const items = await prisma.tutorialVideo.findMany({
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
  });
  return NextResponse.json({ items: items.map(toTutorialVideo) });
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

  const { data, file, youtubeUrl } = parseTutorialForm(form);
  const youtubeId = youtubeUrl ? parseYouTubeId(youtubeUrl) : null;
  if (youtubeUrl && !youtubeId) {
    return jsonError(400, "Enter a valid YouTube URL", "INVALID_YOUTUBE_URL");
  }
  if (!file && !youtubeId) return jsonError(400, "Upload a video or paste a YouTube URL", "VIDEO_REQUIRED");

  const parsed = tutorialCreateSchema.safeParse(data);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid tutorial details", "INVALID_BODY");
  }

  let videoUrl: string | null = null;
  if (file) {
    const fileError = videoFileError(file);
    if (fileError) return jsonError(400, fileError, "INVALID_FILE");

    const objectPath = `tutorials/${slugify(data.title)}-${Date.now()}.${videoExtension(file.name)}`;
    try {
      const uploaded = await uploadToSupabaseS3({ objectPath, file });
      videoUrl = uploaded.publicUrl;
    } catch (error) {
      console.error("[admin/tutorials] upload failed", error);
      return jsonError(502, error instanceof Error ? error.message : "Upload failed", "UPLOAD_FAILED");
    }
    if (!videoUrl) {
      return jsonError(
        502,
        "Storage is not configured with a public base URL (SUPABASE_URL missing)",
        "STORAGE_URL_MISSING"
      );
    }
  }

  const metadata = {
    title: parsed.data.title,
    description: parsed.data.description,
    roles: parsed.data.roles,
    placements: parsed.data.placements,
    chapters: parsed.data.chapters,
    durationMinutes: parsed.data.durationMinutes,
    sortOrder: parsed.data.sortOrder,
    isPublished: parsed.data.isPublished,
  };
  const item = await prisma.tutorialVideo.create({
    data: {
      ...metadata,
      videoUrl,
      youtubeId,
      thumbnailUrl: youtubeId ? youtubeThumbnail(youtubeId) : null,
      uploadedBy: getSessionUserId(session),
    },
  });

  return NextResponse.json({ item: toTutorialVideo(item) }, { status: 201 });
}
