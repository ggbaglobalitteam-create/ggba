-- CreateTable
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
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "GlobalEvent_isPublished_sortOrder_idx" ON "GlobalEvent"("isPublished", "sortOrder");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "GlobalEvent_startsAt_idx" ON "GlobalEvent"("startsAt");
