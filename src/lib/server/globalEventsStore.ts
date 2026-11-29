import { prisma } from "@/lib/prisma";
import { toGlobalEvent, type GlobalEventItem } from "@/lib/globalEvents";

let schemaReady: Promise<void> | undefined;

// Kept in sync with prisma/migrations/20261128010000_add_global_events/migration.sql.
// Some environments (including staging) predate that migration, so the API
// makes sure the table is present before reading or writing events.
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

/** Idempotent and cached per server process. */
export function ensureGlobalEventTable(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await prisma.$executeRawUnsafe(CREATE_TABLE_SQL);
      for (const statement of CREATE_INDEXES_SQL) {
        await prisma.$executeRawUnsafe(statement);
      }
    })().catch((error) => {
      schemaReady = undefined;
      throw error;
    });
  }
  return schemaReady;
}

/** Reads events, creating the table first if this environment is behind on migrations. */
export async function listGlobalEvents(options: { publishedOnly?: boolean } = {}): Promise<GlobalEventItem[]> {
  await ensureGlobalEventTable();

  const rows = await prisma.globalEvent.findMany({
    where: options.publishedOnly ? { isPublished: true } : undefined,
    orderBy: options.publishedOnly
      ? [{ sortOrder: "asc" }, { startsAt: "desc" }, { createdAt: "desc" }]
      : [{ sortOrder: "asc" }, { createdAt: "desc" }],
    take: options.publishedOnly ? 100 : undefined,
  });

  return rows.map(toGlobalEvent);
}
