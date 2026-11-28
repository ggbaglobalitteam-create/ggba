import "dotenv/config";

import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");

const pool = new Pool({ connectionString, max: 1, allowExitOnIdle: true });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  const file = new URL("../src/lib/tutorialsSeed.json", import.meta.url);
  const entries = JSON.parse(await readFile(file, "utf8"));

  let created = 0;
  let updated = 0;

  for (const entry of entries) {
    const data = {
      title: entry.title,
      description: entry.description,
      videoUrl: entry.videoUrl,
      youtubeId: entry.youtubeId || null,
      thumbnailUrl: entry.thumbnailUrl,
      roles: entry.roles,
      placements: entry.placements,
      chapters: entry.chapters,
      durationMinutes: entry.durationMinutes,
      sortOrder: entry.sortOrder,
      isPublished: entry.isPublished,
    };

    const existing = await prisma.tutorialVideo.findUnique({
      where: { id: entry.id },
      select: { id: true },
    });

    if (existing) {
      await prisma.tutorialVideo.update({ where: { id: existing.id }, data });
      updated += 1;
    } else {
      await prisma.tutorialVideo.create({ data: { ...data, id: entry.id } });
      created += 1;
    }
  }

  console.log(`Tutorial seed complete: ${created} created, ${updated} updated.`);
}

main()
  .catch((error) => {
    console.error("[seed-tutorials]", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
