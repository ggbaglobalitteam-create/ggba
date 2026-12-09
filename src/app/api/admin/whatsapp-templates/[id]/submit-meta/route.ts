import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";

const META_GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION?.trim() || "v21.0";

function buildSampleValues(count: number): string[] {
  const samples = [
    "Rahul",
    "GGBA-1001",
    "https://portal.ggbaglobal.com",
    "Application status updated to Under Review",
  ];
  return Array.from({ length: count }, (_, idx) => samples[idx] || `Sample_${idx + 1}`);
}

export async function POST(_req: Request, ctx: { params: { id: string } }) {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim();
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!wabaId || !accessToken) {
    return jsonError(
      400,
      "WHATSAPP_BUSINESS_ACCOUNT_ID and WHATSAPP_ACCESS_TOKEN must be set in .env.",
      "MISSING_CONFIG"
    );
  }

  const template = await prisma.whatsAppTemplate.findUnique({
    where: { id: ctx.params.id },
  });
  if (!template) return jsonError(404, "Template not found", "NOT_FOUND");

  const matches = template.body.match(/\{\{(\d+)\}\}/g) || [];
  const maxVar = matches.reduce((max, token) => {
    const n = Number.parseInt(token.replace(/\D/g, ""), 10);
    return Number.isFinite(n) && n > max ? n : max;
  }, 0);

  const bodyComponent: Record<string, unknown> = {
    type: "BODY",
    text: template.body,
  };
  if (maxVar > 0) {
    bodyComponent.example = {
      body_text: [buildSampleValues(maxVar)],
    };
  }

  const endpoint = `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(wabaId)}/message_templates`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: template.metaTemplateName,
      language: template.language || "en",
      category: template.category || "UTILITY",
      components: [bodyComponent],
    }),
  });

  const payload = (await response.json().catch(() => null)) as
    | { id?: string; status?: string; error?: { message?: string; error_user_msg?: string } }
    | null;

  if (!response.ok) {
    const msg =
      payload?.error?.error_user_msg ||
      payload?.error?.message ||
      `Meta API returned HTTP ${response.status}`;
    return jsonError(400, msg, "META_SUBMIT_FAILED");
  }

  return NextResponse.json({
    success: true,
    metaTemplateId: payload?.id,
    status: payload?.status || "PENDING",
    message: `Submitted "${template.metaTemplateName}" (${template.language}) to Meta. Status: ${payload?.status || "PENDING"}. Click "Sync from Meta" once approved.`,
  });
}
