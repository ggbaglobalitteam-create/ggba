import { NextResponse } from "next/server";
import { auth } from "@/auth";

export type ApiErrorShape = { error: string; code?: string };

export function jsonError(status: number, error: string, code?: string) {
  return NextResponse.json({ error, code } satisfies ApiErrorShape, { status });
}

export async function requireSession() {
  const session = await auth();
  if (!session?.user) return null;
  return session;
}

type SessionClaims = { user?: { id?: unknown; role?: unknown } | null } | null;

export function getSessionRole(session: SessionClaims): "APPLICANT" | "AGENT" | "ADMIN" | null {
  const raw = session?.user?.role;
  if (!raw) return null;
  const upper = String(raw).toUpperCase();
  if (upper === "APPLICANT" || upper === "AGENT" || upper === "ADMIN") return upper;
  return null;
}

export function getSessionUserId(session: SessionClaims): string | null {
  const id = session?.user?.id;
  return typeof id === "string" && id.length > 0 ? id : null;
}

