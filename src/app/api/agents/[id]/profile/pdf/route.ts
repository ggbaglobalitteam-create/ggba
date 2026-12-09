import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { createAgentRegistrationPdf } from "@/lib/pdf/agentRegistrationPdf";
import { downloadPdf } from "@/lib/pdf/download";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const session = await requireSession();
  const userId = getSessionUserId(session);
  const role = getSessionRole(session);
  if (!userId) return jsonError(401, "Sign in to download the registration form.");
  if (role !== "AGENT" && role !== "ADMIN") return jsonError(403, "Forbidden.");

  const agent = await prisma.agent.findFirst({
    where: {
      OR: [{ id: params.id }, { userId: params.id }],
      ...(role === "AGENT" ? { userId } : {}),
    },
    select: {
      id: true, status: true, companyName: true, address: true, businessRegistrationNo: true, taxId: true,
      directorId: true, createdAt: true,
      user: { select: { firstName: true, lastName: true, email: true, phone: true, emailVerified: true } },
      documents: {
        select: { type: true, label: true, fileName: true, status: true, createdAt: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });
  if (!agent) return jsonError(404, "Agent registration not found.");
  return downloadPdf(await createAgentRegistrationPdf(agent), `agent-registration-${agent.id}.pdf`);
}
