ALTER TABLE "ApplicationAssignment" ADD COLUMN "documentUrls" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "AuthThrottle" (
    "key" TEXT NOT NULL,
    "hits" INTEGER NOT NULL DEFAULT 1,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuthThrottle_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "DocumentAssessment" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "readability" TEXT,
    "expiresOn" TIMESTAMP(3),
    "confidence" INTEGER,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentAssessment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuthThrottle_expiresAt_idx" ON "AuthThrottle"("expiresAt");

CREATE INDEX "DocumentAssessment_status_createdAt_idx" ON "DocumentAssessment"("status", "createdAt");

CREATE UNIQUE INDEX "DocumentAssessment_scope_documentId_fileUrl_key" ON "DocumentAssessment"("scope", "documentId", "fileUrl");
