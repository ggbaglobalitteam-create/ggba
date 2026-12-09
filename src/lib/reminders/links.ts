import type { PendingApplicationSummary } from "./rules";

export const PENDING_WORK_REMINDER_TITLE = "Cases waiting on you";

export function agentDocumentUploadPath(applicationId?: string | null): string {
  const base = "/portal/agent/upload-documents";
  return applicationId ? `${base}/${encodeURIComponent(applicationId)}` : base;
}

export function firstPendingUpload(applications: PendingApplicationSummary[]) {
  return applications.find((application) => application.missingDocuments > 0) ?? applications[0];
}
