CREATE TABLE IF NOT EXISTS "WhatsAppTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "metaTemplateName" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en',
    "category" TEXT NOT NULL DEFAULT 'UTILITY',
    "body" TEXT NOT NULL,
    "variables" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "approvalStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "WhatsAppMessageLog" (
    "id" TEXT NOT NULL,
    "recipientPhone" TEXT NOT NULL,
    "userId" TEXT,
    "applicationId" TEXT,
    "bulkLogId" TEXT,
    "templateName" TEXT,
    "messageBody" TEXT,
    "direction" TEXT NOT NULL DEFAULT 'OUTBOUND',
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "provider" TEXT NOT NULL DEFAULT 'META_CLOUD',
    "providerMessageId" TEXT,
    "error" TEXT,
    "dedupeKey" TEXT,
    "purpose" TEXT,
    "templateLanguage" TEXT,
    "parameters" JSONB,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppMessageLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "BulkWhatsAppLog" (
    "id" TEXT NOT NULL,
    "templateName" TEXT NOT NULL,
    "targetAudience" TEXT NOT NULL,
    "recipientCount" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'SENT',
    "sentByEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BulkWhatsAppLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "WhatsAppConsent" (
    "userId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppConsent_pkey" PRIMARY KEY ("userId","phone","purpose")
);

CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "description" TEXT,
    "website" TEXT,
    "imageUrl" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrganizationMember" (
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "OrganizationMember_pkey" PRIMARY KEY ("organizationId","userId")
);

CREATE TABLE "InstitutionCourse" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InstitutionCourse_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApplicationAssignment" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "organizationId" TEXT,
    "assigneeId" TEXT,
    "assignedById" TEXT NOT NULL,
    "instruction" TEXT NOT NULL,
    "documentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationAssignment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApplicationAssignmentUpdate" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationAssignmentUpdate_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "WhatsAppTemplate" ADD COLUMN IF NOT EXISTS "approvalStatus" TEXT;

ALTER TABLE "WhatsAppMessageLog" ADD COLUMN IF NOT EXISTS "dedupeKey" TEXT;

ALTER TABLE "WhatsAppMessageLog" ADD COLUMN IF NOT EXISTS "purpose" TEXT;

ALTER TABLE "WhatsAppMessageLog" ADD COLUMN IF NOT EXISTS "templateLanguage" TEXT;

ALTER TABLE "WhatsAppMessageLog" ADD COLUMN IF NOT EXISTS "parameters" JSONB;

ALTER TABLE "WhatsAppMessageLog" ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "WhatsAppMessageLog" ADD COLUMN IF NOT EXISTS "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS "WhatsAppTemplate_category_idx" ON "WhatsAppTemplate"("category");

CREATE UNIQUE INDEX IF NOT EXISTS "WhatsAppMessageLog_providerMessageId_key" ON "WhatsAppMessageLog"("providerMessageId");

CREATE UNIQUE INDEX IF NOT EXISTS "WhatsAppMessageLog_dedupeKey_key" ON "WhatsAppMessageLog"("dedupeKey");

CREATE INDEX IF NOT EXISTS "WhatsAppMessageLog_applicationId_createdAt_idx" ON "WhatsAppMessageLog"("applicationId", "createdAt");

CREATE INDEX IF NOT EXISTS "WhatsAppMessageLog_recipientPhone_createdAt_idx" ON "WhatsAppMessageLog"("recipientPhone", "createdAt");

CREATE INDEX IF NOT EXISTS "WhatsAppMessageLog_status_createdAt_idx" ON "WhatsAppMessageLog"("status", "createdAt");

CREATE INDEX IF NOT EXISTS "WhatsAppMessageLog_userId_createdAt_idx" ON "WhatsAppMessageLog"("userId", "createdAt");

CREATE INDEX IF NOT EXISTS "WhatsAppMessageLog_status_nextAttemptAt_idx" ON "WhatsAppMessageLog"("status", "nextAttemptAt");

CREATE INDEX IF NOT EXISTS "WhatsAppMessageLog_bulkLogId_idx" ON "WhatsAppMessageLog"("bulkLogId");

CREATE INDEX "Organization_published_kind_country_idx" ON "Organization"("published", "kind", "country");

CREATE INDEX "OrganizationMember_userId_idx" ON "OrganizationMember"("userId");

CREATE INDEX "InstitutionCourse_organizationId_idx" ON "InstitutionCourse"("organizationId");

CREATE INDEX "ApplicationAssignment_applicationId_revokedAt_idx" ON "ApplicationAssignment"("applicationId", "revokedAt");

CREATE INDEX "ApplicationAssignment_assigneeId_revokedAt_idx" ON "ApplicationAssignment"("assigneeId", "revokedAt");

CREATE INDEX "ApplicationAssignment_organizationId_revokedAt_idx" ON "ApplicationAssignment"("organizationId", "revokedAt");

CREATE INDEX "ApplicationAssignmentUpdate_assignmentId_createdAt_idx" ON "ApplicationAssignmentUpdate"("assignmentId", "createdAt");

ALTER TABLE "OrganizationMember" ADD CONSTRAINT "OrganizationMember_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrganizationMember" ADD CONSTRAINT "OrganizationMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "InstitutionCourse" ADD CONSTRAINT "InstitutionCourse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ApplicationAssignment" ADD CONSTRAINT "ApplicationAssignment_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ApplicationAssignment" ADD CONSTRAINT "ApplicationAssignment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ApplicationAssignment" ADD CONSTRAINT "ApplicationAssignment_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ApplicationAssignment" ADD CONSTRAINT "ApplicationAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ApplicationAssignmentUpdate" ADD CONSTRAINT "ApplicationAssignmentUpdate_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ApplicationAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ApplicationAssignmentUpdate" ADD CONSTRAINT "ApplicationAssignmentUpdate_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ApplicationAssignment" ADD CONSTRAINT "ApplicationAssignment_one_destination" CHECK (("organizationId" IS NULL) <> ("assigneeId" IS NULL));
