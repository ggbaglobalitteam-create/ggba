import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

export function hashAuthToken(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function allowAuthAttempt(scope: string, identity: string, limit: number, windowMs: number) {
  const window = Math.floor(Date.now() / windowMs);
  const key = hashAuthToken(`${scope}:${identity}:${window}`);
  const row = await prisma.authThrottle.upsert({
    where: { key }, update: { hits: { increment: 1 } },
    create: { key, expiresAt: new Date((window + 1) * windowMs) },
    select: { hits: true },
  });
  return row.hits <= limit;
}
