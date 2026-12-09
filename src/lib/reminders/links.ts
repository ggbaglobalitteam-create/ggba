import type { PendingApplicationSummary } from "./rules";

export const PENDING_WORK_REMINDER_TITLE = "Cases waiting on you";

export function agentDocumentUploadPath(applicationId?: string | null): string {
  const base = "/portal/agent/upload-documents";
  return applicationId ? `${base}/${encodeURIComponent(applicationId)}` : base;
}

export function firstPendingUpload(applications: PendingApplicationSummary[]) {
  return applications.find((application) => application.missingDocuments > 0) ?? applications[0];
}


export function pendingWorkAction(application?: PendingApplicationSummary) {
  if (application?.assignmentOnly) return { path: "/portal/assignments", label: "Open assigned work" };
  if (application && application.missingDocuments === 0) {
    const id = encodeURIComponent(application.id);
    return application.formNotSubmitted
      ? { path: `/portal/agent/applicants/new?applicationId=${id}`, label: "Resume application" }
      : { path: `/portal/agent/applicants/${id}`, label: "Review application" };
  }
  return { path: agentDocumentUploadPath(application?.id), label: "Upload documents" };
}
