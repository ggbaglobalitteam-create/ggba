import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";

export const dynamic = "force-dynamic";

const course = z.object({
  id: z.string().optional(),
  organizationId: z.string().min(1),
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().max(3000).optional(),
  active: z.boolean(),
});

export async function GET() {
  const userId = getSessionUserId(await requireSession());
  if (!userId) return jsonError(401, "Unauthorized");
  const items = await prisma.organization.findMany({
    where: { kind: "INSTITUTION", members: { some: { userId } } },
    select: { id: true, name: true, country: true, courses: { orderBy: { title: "asc" } } },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const userId = getSessionUserId(await requireSession());
  if (!userId) return jsonError(401, "Unauthorized");
  const parsed = course.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Enter the course title and institution.");
  const { id, organizationId, ...data } = parsed.data;
  const organization = { id: organizationId, kind: "INSTITUTION", members: { some: { userId } } };
  if (id) {
    const updated = await prisma.institutionCourse.updateMany({ where: { id, organization }, data });
    return updated.count ? NextResponse.json({ ok: true }) : jsonError(404, "Course not found.");
  }
  const created = await prisma.$transaction(async (tx) => {
    const membership = await tx.$queryRaw<{ userId: string }[]>`
      SELECT "userId" FROM "OrganizationMember"
      WHERE "organizationId" = ${organizationId} AND "userId" = ${userId}
      FOR KEY SHARE
    `;
    if (!membership.length) return null;
    const member = await tx.organization.findFirst({ where: organization, select: { id: true } });
    return member ? tx.institutionCourse.create({ data: { ...data, organizationId } }) : null;
  });
  return created ? NextResponse.json(created, { status: 201 }) : jsonError(404, "Institution not found.");
}
