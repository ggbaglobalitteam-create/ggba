ALTER TABLE "WhatsAppTemplate"
  ADD COLUMN "headerText" TEXT,
  ADD COLUMN "footerText" TEXT,
  ADD COLUMN "metaTemplateId" TEXT,
  ADD COLUMN "rejectionReason" TEXT,
  ADD COLUMN "submittedAt" TIMESTAMP(3);

CREATE INDEX "WhatsAppTemplate_metaTemplateName_language_idx"
  ON "WhatsAppTemplate"("metaTemplateName", "language");
