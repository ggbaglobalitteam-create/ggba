import { NextResponse } from "next/server";

import { getSessionRole, requireSession } from "@/lib/api/routeUtils";
import { tutorialsForRole } from "@/lib/tutorials";
import { toTutorialVideo } from "@/lib/tutorialValidation";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Published tutorials visible to the caller: ALL + the caller's role. */
export async function GET() {
  // Public (e.g. registration) pages also need tutorials; anonymous callers only see ALL.
  const session = await requireSession();
  const role = getSessionRole(session);

  const rows = await prisma.tutorialVideo.findMany({
    where: { isPublished: true },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
  });

  const items = tutorialsForRole(role, rows.map(toTutorialVideo));
  return NextResponse.json(
    { items },
    { headers: { "Cache-Control": "no-store" } }
  );
}
