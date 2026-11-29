-- CreateTable
CREATE TABLE "WebVisit" (
    "id" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "referrer" TEXT,
    "visitorId" TEXT,
    "ip" TEXT,
    "country" TEXT,
    "countryCode" TEXT,
    "city" TEXT,
    "region" TEXT,
    "device" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "duration" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebVisit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WebVisit_createdAt_idx" ON "WebVisit"("createdAt");

-- CreateIndex
CREATE INDEX "WebVisit_countryCode_idx" ON "WebVisit"("countryCode");

-- CreateIndex
CREATE INDEX "WebVisit_path_idx" ON "WebVisit"("path");

-- CreateIndex
CREATE INDEX "WebVisit_visitorId_createdAt_idx" ON "WebVisit"("visitorId", "createdAt");
