import { getSessionRole, getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";
import { createApplicationPdf } from "@/lib/pdf/applicationPdf";
import { downloadPdf } from "@/lib/pdf/download";
import { prisma } from "@/lib/prisma";
import { DEFAULT_CONFIG, VISA_CONFIGS } from "@/lib/visaConfig";
import { tryNormalizeVisaConfig } from "@/lib/visaConfigSchema";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const session = await requireSession();
  const role = getSessionRole(session);
  const userId = getSessionUserId(session);
  if (!role || !userId) return jsonError(401, "Sign in to download the application form.");

  const app = await prisma.application.findUnique({
    where: {
      id: params.id,
      ...(role === "APPLICANT" ? { applicantId: userId } : {}),
      ...(role === "AGENT" ? { agent: { userId } } : {}),
    },
    select: {
      id: true, visaConfigKey: true, formData: true, destinationCountry: true, purpose: true,
      agent: { select: { companyName: true } },
    },
  });
  if (!app) return jsonError(404, "Application not found.");
  const formData = app.formData as Record<string, unknown> | null;
  const submittedAt = formData?.__submittedAt;
  if (typeof submittedAt !== "string" || !submittedAt.trim()) {
    return jsonError(409, "The PDF is available once the form is submitted.");
  }

  const override = await prisma.visaConfigOverride.findUnique({
    where: { configKey: app.visaConfigKey, status: "PUBLISHED" },
    select: { config: true },
  });
  const config = (override && tryNormalizeVisaConfig(override.config)) ?? VISA_CONFIGS[app.visaConfigKey] ?? DEFAULT_CONFIG;
  const pdf = await createApplicationPdf({
    applicationId: app.id,
    purpose: app.purpose,
    destinationCountry: app.destinationCountry,
    submittedAtIso: submittedAt,
    formData,
    steps: config.steps,
    agency: app.agent?.companyName,
    submittedByAgent: Boolean(app.agent),
  });
  return downloadPdf(pdf, `application-${app.id}.pdf`);
}
