import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { prisma } from "@/lib/prisma";
import { assignmentFor } from "@/lib/institutionAssignments";
import { readStoredDocument } from "@/lib/storage/supabaseS3";

export async function GET(_request: Request, { params }: { params: { path: string[] } }) {
  const session = await requireSession();
  const role = getSessionRole(session);
  const userId = getSessionUserId(session);
  if (!role || !userId) return jsonError(401, "Sign in to access this document.");
  const [scope, id, directory] = params.path;
  const url = `/api/secure-files/${params.path.map(encodeURIComponent).join("/")}`;
  let allowed = false;

  if (scope === "agents") {
    allowed = Boolean(await prisma.agentDocument.findFirst({
      where: { agentId: id, fileUrl: url, ...(role === "ADMIN" ? {} : { agent: { userId } }) },
      select: { id: true },
    }));
  } else if (scope === "applications") {
    const application = await prisma.application.findUnique({
      where: { id },
      select: { applicantId: true, agent: { select: { userId: true } } },
    });
    if (application && (role === "ADMIN" || application.applicantId === userId || application.agent?.userId === userId)) {
      allowed = directory === "decision-letters"
        ? Boolean(await prisma.statusHistory.findFirst({
          where: {
            applicationId: id, note: { endsWith: `Decision letter: ${url}` },
            ...(role === "APPLICANT" ? { notifiedApplicant: true } : {}),
          },
          select: { id: true },
        }))
        : Boolean(await prisma.document.findFirst({
          where: { applicationId: id, fileUrl: url }, select: { id: true },
        }));
    }
  }
  if (!allowed && scope === "applications" && directory !== "decision-letters") {
    const document = await prisma.document.findFirst({ where: { applicationId: id, fileUrl: url }, select: { id: true } });
    if (document) allowed = Boolean(await prisma.applicationAssignment.findFirst({
      where: {
        applicationId: id, revokedAt: null, documentIds: { has: document.id }, documentUrls: { has: url },
        ...assignmentFor(userId),
      },
      select: { id: true },
    }));
  }
  if (!allowed) return jsonError(404, "Document not found.");

  const file = await readStoredDocument(url).catch(() => null);
  if (!file?.Body) return jsonError(404, "Document not found.");
  const filename = params.path.at(-1)?.replace(/[^\w.-]/g, "_") || "document";
  return new Response(file.Body.transformToWebStream(), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
