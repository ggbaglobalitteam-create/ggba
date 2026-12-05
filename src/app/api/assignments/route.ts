import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { createNotifications } from "@/lib/notifications";

const assignment = z.object({
  applicationId: z.string().min(1),
  organizationId: z.string().min(1).optional(),
  assigneeEmail: z.string().email().optional(),
  instruction: z.string().trim().min(1).max(500),
  documentIds: z.array(z.string()).max(50).default([]),
}).refine((data) => Boolean(data.organizationId) !== Boolean(data.assigneeEmail));
const change = z.discriminatedUnion("action", [
  z.object({ action: z.literal("revoke"), id: z.string().min(1) }),
  z.object({
    action: z.literal("update"), id: z.string().min(1),
    status: z.enum(["IN_PROGRESS", "COMPLETED", "REQUIRES_INFO"]),
    note: z.string().trim().max(2000).optional(),
  }),
]);

function assignedTo(userId: string): Prisma.ApplicationAssignmentWhereInput {
  return { OR: [{ assigneeId: userId }, { organization: { members: { some: { userId } } } }] };
}

export async function GET(request: Request) {
  const session = await requireSession();
  const userId = getSessionUserId(session);
  if (!userId) return jsonError(401, "Unauthorized");
  const admin = getSessionRole(session) === "ADMIN";
  const applicationId = new URL(request.url).searchParams.get("applicationId");
  const items = await prisma.applicationAssignment.findMany({
    where: {
      ...(applicationId ? { applicationId } : {}),
      ...(admin ? {} : { revokedAt: null, ...assignedTo(userId) }),
    },
    include: {
      organization: { select: { name: true } },
      assignee: { select: { firstName: true, lastName: true } },
      application: { select: {
        status: true, destinationCountry: true, purpose: true,
        documents: { select: { id: true, name: true, fileUrl: true } },
      } },
      updates: { orderBy: { createdAt: "desc" }, take: 10 },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return NextResponse.json({ items: items.map((item) => ({
    ...item,
    application: {
      ...item.application,
      documents: item.application.documents.filter((doc) => item.documentIds.includes(doc.id) && doc.fileUrl && item.documentUrls.includes(doc.fileUrl)),
    },
  })) });
}

export async function POST(request: Request) {
  const session = await requireSession();
  const userId = getSessionUserId(session);
  if (!userId || getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden");
  const parsed = assignment.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Choose one assignee and enter the required action.");
  const { applicationId, organizationId, assigneeEmail, instruction, documentIds } = parsed.data;
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { documents: { select: { id: true, fileUrl: true } } },
  });
  if (!application) return jsonError(404, "Application not found.");
  if (documentIds.some((id) => !application.documents.some((doc) => doc.id === id && doc.fileUrl?.startsWith("/api/secure-files/")))) {
    return jsonError(400, "Only private documents from this application can be shared.");
  }
  const destination = organizationId
    ? await prisma.organization.findFirst({
      where: { id: organizationId, kind: "INSTITUTION" },
      select: { id: true, members: { select: { userId: true } } },
    })
    : null;
  const assignee = assigneeEmail
    ? await prisma.user.findFirst({
      where: { email: assigneeEmail.toLowerCase(), suspended: false, emailVerified: { not: null } }, select: { id: true },
    })
    : null;
  if (!destination && !assignee) return jsonError(404, "Eligible assignee not found.");

  const item = await prisma.$transaction(async (tx) => {
    const created = await tx.applicationAssignment.create({
      data: { applicationId, organizationId, assigneeId: assignee?.id, assignedById: userId, instruction, documentIds,
        documentUrls: application.documents.flatMap((doc) => documentIds.includes(doc.id) && doc.fileUrl ? [doc.fileUrl] : []), },
    });
    const recipients = destination?.members.map((member) => member.userId) ?? (assignee ? [assignee.id] : []);
    await createNotifications(tx, recipients.map((recipientId) => ({
      userId: recipientId, type: "SYSTEM", title: "Application action assigned",
      body: "Open the assigned work page to review the request.",
    })));
    return created;
  });
  return NextResponse.json(item, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await requireSession();
  const userId = getSessionUserId(session);
  if (!userId) return jsonError(401, "Unauthorized");
  const admin = getSessionRole(session) === "ADMIN";
  const parsed = change.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid assignment update.");
  const data = parsed.data;
  if (data.action === "revoke") {
    if (!admin) return jsonError(403, "Forbidden");
    await prisma.applicationAssignment.updateMany({ where: { id: data.id, revokedAt: null }, data: { revokedAt: new Date() } });
    return NextResponse.json({ ok: true });
  }
  const saved = await prisma.$transaction(async (tx) => {
    const item = await tx.applicationAssignment.updateMany({
      where: { id: data.id, revokedAt: null, ...assignedTo(userId) },
      data: { revokedAt: null },
    });
    if (!item.count) return null;
    return tx.applicationAssignmentUpdate.create({
      data: { assignmentId: data.id, authorId: userId, status: data.status, note: data.note },
    });
  });
  return saved ? NextResponse.json(saved) : jsonError(404, "Active assignment not found.");
}
