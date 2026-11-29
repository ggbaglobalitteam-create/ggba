import "dotenv/config";

import { readFile } from "node:fs/promises";
import { Pool } from "pg";

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error("DIRECT_URL or DATABASE_URL is not set");

const pool = new Pool({ connectionString, max: 1, allowExitOnIdle: true });

// The column is TIMESTAMP WITHOUT TIME ZONE and Prisma reads it back as UTC,
// so insert the UTC wall-clock value instead of letting pg use the local TZ.
const toDbTimestamp = (iso) => (iso ? new Date(iso).toISOString().replace("T", " ").replace("Z", "") : null);

// Kept in sync with prisma/migrations/20261128010000_add_global_events/migration.sql.
// The staging database predates the migration history in this repo, so the seed
// script also makes sure the table exists before inserting anything.
const CREATE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS "GlobalEvent" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "location" TEXT,
  "country" TEXT,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "imageUrl" TEXT,
  "linkUrl" TEXT,
  "isPublished" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "uploadedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GlobalEvent_pkey" PRIMARY KEY ("id")
)`;

const CREATE_INDEXES_SQL = [
  `CREATE INDEX IF NOT EXISTS "GlobalEvent_isPublished_sortOrder_idx" ON "GlobalEvent"("isPublished", "sortOrder")`,
  `CREATE INDEX IF NOT EXISTS "GlobalEvent_startsAt_idx" ON "GlobalEvent"("startsAt")`,
];

const UPSERT_SQL = `
INSERT INTO "GlobalEvent" (
  "id", "title", "description", "location", "country", "startsAt", "endsAt",
  "imageUrl", "linkUrl", "isPublished", "sortOrder", "updatedAt"
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
ON CONFLICT ("id") DO UPDATE SET
  "title" = EXCLUDED."title",
  "description" = EXCLUDED."description",
  "location" = EXCLUDED."location",
  "country" = EXCLUDED."country",
  "startsAt" = EXCLUDED."startsAt",
  "endsAt" = EXCLUDED."endsAt",
  "imageUrl" = EXCLUDED."imageUrl",
  "linkUrl" = EXCLUDED."linkUrl",
  "isPublished" = EXCLUDED."isPublished",
  "sortOrder" = EXCLUDED."sortOrder",
  "updatedAt" = NOW()
`;

async function main() {
  await pool.query(CREATE_TABLE_SQL);
  for (const statement of CREATE_INDEXES_SQL) await pool.query(statement);

  const file = new URL("../src/lib/globalEventsSeed.json", import.meta.url);
  const entries = JSON.parse(await readFile(file, "utf8"));

  for (const entry of entries) {
    await pool.query(UPSERT_SQL, [
      entry.id,
      entry.title,
      entry.description ?? null,
      entry.location ?? null,
      entry.country ?? null,
      toDbTimestamp(entry.startsAt),
      toDbTimestamp(entry.endsAt),
      entry.imageUrl ?? null,
      entry.linkUrl ?? null,
      entry.isPublished ?? true,
      entry.sortOrder ?? 0,
    ]);
  }

  console.log(`Event seed complete: ${entries.length} events ready.`);
}

main()
  .catch((error) => {
    console.error("[seed-events]", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
