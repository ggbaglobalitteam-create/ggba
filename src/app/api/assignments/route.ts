import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { createNotifications } from "@/lib/notifications";
import { formatApplicationRef } from "@/lib/displayId";
import { sendEmail } from "@/lib/email/smtp";
import { wrapInGgbaEmailLayout } from "@/lib/email/templateEngine";
import { sendApplicationAlertWhatsApp } from "@/lib/whatsapp/notifications";
import {
  assignmentFor, institutionAdmissionStatuses, institutionAssignmentFor, isStudentApplication,
} from "@/lib/institutionAssignments";

export const dynamic = "force-dynamic";

const assignment = z
  .object({
    applicationId: z.string().min(1).optional(),
    applicationIds: z.array(z.string().min(1)).min(1).max(50).optional(),
    organizationId: z.string().min(1).optional(),
    assigneeEmail: z.string().email().optional(),
    instruction: z.string().trim().min(1).max(500),
    documentIds: z.array(z.string()).max(50).default([]),
  })
  .refine(
    (data) => Boolean(data.applicationId) || Boolean(data.applicationIds?.length),
    "Select at least one application."
  )
  .refine(
    (data) => Boolean(data.organizationId) !== Boolean(data.assigneeEmail),
    "Choose one assignee."
  );
const change = z.discriminatedUnion("action", [
  z.object({ action: z.literal("revoke"), id: z.string().min(1) }),
  z.object({
    action: z.literal("update"), id: z.string().min(1),
    status: z.enum(["IN_PROGRESS", "COMPLETED", "REQUIRES_INFO", ...institutionAdmissionStatuses]),
    institution: z.boolean().default(false),
    note: z.string().trim().max(2000).optional(),
  }),
]);

export async function GET(request: Request) {
  const session = await requireSession();
  const userId = getSessionUserId(session);
  if (!userId) return jsonError(401, "Unauthorized");
  const admin = getSessionRole(session) === "ADMIN";
  const url = new URL(request.url);
  const applicationId = url.searchParams.get("applicationId");
  const institution = url.searchParams.get("institution") === "1";
  const includeAssignees = admin && !institution && url.searchParams.get("includeAssignees") === "1";

  const [items, assignableUsers] = await Promise.all([
    prisma.applicationAssignment.findMany({
      where: {
        ...(applicationId ? { applicationId } : {}),
        ...(admin && applicationId && !institution ? {} : {
          revokedAt: null,
          ...(institution ? institutionAssignmentFor(userId) : assignmentFor(userId)),
        }),
      },
      include: {
        organization: { select: { name: true } },
        assignee: { select: { id: true, firstName: true, lastName: true, email: true, role: true } },
        assignedBy: { select: { firstName: true, lastName: true, email: true } },
        application: {
          select: {
            id: true,
            status: true,
            destinationCountry: true,
            purpose: true,
            applicant: { select: { firstName: true, lastName: true, email: true } },
            documents: { select: { id: true, name: true, fileUrl: true } },
          },
        },
        updates: {
          include: { author: { select: { firstName: true, lastName: true, role: true } } },
          orderBy: { createdAt: "desc" },
          take: 20,
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    includeAssignees
      ? prisma.user.findMany({
          where: { suspended: false, emailVerified: { not: null } },
          select: { id: true, firstName: true, lastName: true, email: true, role: true },
          orderBy: [{ role: "asc" }, { firstName: "asc" }],
          take: 200,
        })
      : Promise.resolve(undefined),
  ]);

  return NextResponse.json({
    items: items.map((item) => ({
      ...item,
      application: {
        ...item.application,
        documents: item.application.documents.filter(
          (doc) =>
            item.documentIds.includes(doc.id) &&
            doc.fileUrl &&
            item.documentUrls.includes(doc.fileUrl)
        ),
      },
    })),
    ...(assignableUsers ? { assignableUsers } : {}),
  });
}

function getPortalBaseUrl(): string {
  const raw =
    process.env.NEXTAUTH_URL ||
    process.env.APP_URL ||
    "https://portal.ggbaglobal.com";
  return raw.replace(/\/+$/, "");
}

export async function POST(request: Request) {
  const session = await requireSession();
  const userId = getSessionUserId(session);
  if (!userId || getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden");
  const parsed = assignment.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Choose one assignee and enter the required action.");
  const { applicationId, applicationIds, organizationId, assigneeEmail, instruction, documentIds } = parsed.data;

  const targetIds = Array.from(
    new Set(applicationIds?.length ? applicationIds : applicationId ? [applicationId] : [])
  );
  if (targetIds.length === 0) return jsonError(400, "Select at least one application.");
  if (documentIds.length > 0 && targetIds.length > 1) {
    return jsonError(400, "Specific document sharing is only supported when assigning a single application.");
  }

  const applications = await prisma.application.findMany({
    where: { id: { in: targetIds } },
    select: {
      id: true,
      destinationCountry: true,
      purpose: true,
      documents: { select: { id: true, fileUrl: true } },
    },
  });
  if (applications.length !== targetIds.length) {
    return jsonError(404, "One or more selected applications were not found.");
  }

  if (organizationId && applications.some((app) => !isStudentApplication(app.purpose))) {
    return jsonError(400, "Only student applications can be assigned to an institution.");
  }

  const singleApp = applications.length === 1 ? applications[0] : null;
  if (
    singleApp &&
    documentIds.some(
      (id) => !singleApp.documents.some((doc) => doc.id === id && doc.fileUrl?.startsWith("/api/secure-files/"))
    )
  ) {
    return jsonError(400, "Only private documents from this application can be shared.");
  }

  const destination = organizationId
    ? await prisma.organization.findFirst({
        where: { id: organizationId, kind: "INSTITUTION" },
        select: {
          id: true,
          name: true,
          members: {
            select: {
              userId: true,
              user: { select: { id: true, email: true, firstName: true, phone: true, suspended: true } },
            },
          },
        },
      })
    : null;
  const assignee = assigneeEmail
    ? await prisma.user.findFirst({
        where: { email: assigneeEmail.toLowerCase(), suspended: false, emailVerified: { not: null } },
        select: { id: true, email: true, firstName: true, phone: true },
      })
    : null;
  if (!destination && !assignee) return jsonError(404, "Eligible assignee not found.");

  const recipientUsers = destination
    ? destination.members.map((m) => m.user).filter((u) => !u.suspended)
    : assignee
      ? [assignee]
      : [];

  const createdItems = await prisma.$transaction(async (tx) => {
    const created = [];
    for (const app of applications) {
      const docUrls = singleApp
        ? app.documents.flatMap((doc) => (documentIds.includes(doc.id) && doc.fileUrl ? [doc.fileUrl] : []))
        : [];
      const row = await tx.applicationAssignment.create({
        data: {
          applicationId: app.id,
          organizationId,
          assigneeId: assignee?.id,
          assignedById: userId,
          instruction,
          documentIds: singleApp ? documentIds : [],
          documentUrls: docUrls,
        },
      });
      created.push(row);
    }

    if (recipientUsers.length > 0) {
      const notifTitle =
        applications.length === 1
          ? `Action Assigned (${formatApplicationRef(applications[0].id)})`
          : `${applications.length} Applications Assigned for Action`;
      const notifBody =
        applications.length === 1
          ? `${applications[0].destinationCountry} (${applications[0].purpose}): ${instruction.slice(0, 180)}`
          : `${applications.length} applications assigned: ${instruction.slice(0, 180)}`;

      await createNotifications(
        tx,
        recipientUsers.map((recipient) => ({
          userId: recipient.id,
          type: "SYSTEM",
          title: notifTitle,
          body: notifBody,
          ...(applications.length === 1 ? { applicationId: applications[0].id } : {}),
        }))
      );
    }

    return created;
  });

  // Best-effort Email & WhatsApp alerts to assigned user(s)
  const portalPath = destination ? "/portal/institution#applications" : "/portal/assignments";
  const assignmentsUrl = `${getPortalBaseUrl()}${portalPath}`;
  const appSummaryList = applications
    .slice(0, 5)
    .map((app) => `• ${formatApplicationRef(app.id)} — ${app.destinationCountry} (${app.purpose})`)
    .join("\n");
  const emailSubject =
    applications.length === 1
      ? `[GGBA Global] Application Action Assigned — ${formatApplicationRef(applications[0].id)}`
      : `[GGBA Global] ${applications.length} Applications Assigned for Your Action`;

  await Promise.allSettled(
    recipientUsers.map(async (recipient) => {
      const greeting = recipient.firstName?.trim() ? `Dear ${recipient.firstName.trim()},` : "Dear Partner,";
      const bodyText = [
        greeting,
        "",
        applications.length === 1
          ? "An application has been assigned to you for action and updates:"
          : `${applications.length} applications have been assigned to you for action and updates:`,
        appSummaryList,
        applications.length > 5 ? `...and ${applications.length - 5} more.` : "",
        "",
        `Required Action: ${instruction}`,
        "",
        "Open Assigned Work in your portal to review details and post status updates.",
      ]
        .filter(Boolean)
        .join("\n");

      const html = wrapInGgbaEmailLayout(bodyText, {
        subject: emailSubject,
        actionText: "Open Assigned Work",
        actionUrl: assignmentsUrl,
      });

      await sendEmail({
        to: recipient.email,
        subject: emailSubject,
        text: `${bodyText}\n\nOpen Assigned Work: ${assignmentsUrl}`,
        html,
      }).catch((err) => console.error("[assignments] email alert failed", err));

      if (recipient.phone && applications[0]) {
        await sendApplicationAlertWhatsApp({
          userId: recipient.id,
          phone: recipient.phone,
          recipientName: recipient.firstName || "Partner",
          applicationId: applications[0].id,
          summary:
            applications.length === 1
              ? `Assigned for action: ${instruction}`
              : `${applications.length} applications assigned: ${instruction}`,
          portalPath,
        }).catch((err) => console.error("[assignments] WhatsApp alert failed", err));
      }
    })
  );

  return NextResponse.json(
    targetIds.length === 1 ? createdItems[0] : { items: createdItems, count: createdItems.length },
    { status: 201 }
  );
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
    await prisma.applicationAssignment.updateMany({
      where: { id: data.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  }
  const institution = data.institution || data.status === "ADMISSION_OFFERED" || data.status === "ADMISSION_DECLINED";
  const saved = await prisma.$transaction(async (tx) => {
    // Serialize updates with revocation so a revoked case cannot receive a later update.
    await tx.$queryRaw`SELECT id FROM "ApplicationAssignment" WHERE id = ${data.id} FOR NO KEY UPDATE`;
    const existing = await tx.applicationAssignment.findFirst({
      where: { id: data.id, revokedAt: null, ...(institution ? institutionAssignmentFor(userId) : assignmentFor(userId)) },
      select: { id: true, applicationId: true, assignedById: true },
    });
    if (!existing) return null;
    const updateRow = await tx.applicationAssignmentUpdate.create({
      data: { assignmentId: data.id, authorId: userId, status: data.status, note: data.note },
    });
    if (existing.assignedById && existing.assignedById !== userId) {
      await createNotifications(tx, [
        {
          userId: existing.assignedById,
          type: "SYSTEM",
          title: `Assignment Update (${formatApplicationRef(existing.applicationId)}): ${data.status.replaceAll("_", " ")}`,
          body: data.note?.trim() || "An assigned user posted a status update.",
          applicationId: existing.applicationId,
        },
      ]);
    }
    return updateRow;
  });
  return saved ? NextResponse.json(saved) : jsonError(404, "Active assignment not found.");
}
