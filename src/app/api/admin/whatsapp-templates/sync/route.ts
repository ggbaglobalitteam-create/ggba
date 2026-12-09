import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";

const META_GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION?.trim() || "v21.0";

type MetaTemplateComponent = {
  type?: string;
  text?: string;
};

type MetaTemplateItem = {
  name?: string;
  language?: string;
  category?: string;
  status?: string;
  components?: MetaTemplateComponent[];
};

function friendlyName(metaName: string): string {
  return metaName
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function extractBodyAndVariables(components: MetaTemplateComponent[] | undefined): {
  body: string;
  variables: string[];
} {
  const bodyComp = (components ?? []).find(
    (c) => String(c.type || "").toUpperCase() === "BODY"
  );
  const body = bodyComp?.text?.trim() || "Approved Meta WhatsApp template";
  const matches = body.match(/\{\{(\d+)\}\}/g) || [];
  const maxIndex = matches.reduce((max, token) => {
    const n = Number.parseInt(token.replace(/\D/g, ""), 10);
    return Number.isFinite(n) && n > max ? n : max;
  }, 0);
  const variables = Array.from({ length: maxIndex }, (_, i) => `param_${i + 1}`);
  return { body, variables };
}

export async function POST() {
  const session = await requireSession();
  if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");
  if (getSessionRole(session) !== "ADMIN") return jsonError(403, "Forbidden", "FORBIDDEN");

  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim();
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();

  if (!wabaId || !accessToken) {
    return jsonError(
      400,
      "WHATSAPP_BUSINESS_ACCOUNT_ID and WHATSAPP_ACCESS_TOKEN must be set in .env to sync from Meta.",
      "MISSING_CONFIG"
    );
  }

  const endpoint = `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(wabaId)}/message_templates?limit=100`;

  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => null)) as
    | {
        data?: MetaTemplateItem[];
        error?: { message?: string };
      }
    | null;

  if (!response.ok) {
    return jsonError(
      502,
      payload?.error?.message || `Meta Graph API returned HTTP ${response.status}`,
      "META_SYNC_FAILED"
    );
  }

  const approved = (payload?.data ?? []).filter(
    (item) => String(item.status || "").toUpperCase() === "APPROVED" && item.name
  );

  let createdCount = 0;
  let updatedCount = 0;

  for (const item of approved) {
    const metaTemplateName = String(item.name).trim();
    const language = String(item.language || "en_US").trim();
    const rawCategory = String(item.category || "UTILITY").toUpperCase();
    const category =
      rawCategory === "MARKETING" || rawCategory === "AUTHENTICATION"
        ? rawCategory
        : "UTILITY";
    const { body, variables } = extractBodyAndVariables(item.components);

    const existing = await prisma.whatsAppTemplate.findFirst({
      where: { metaTemplateName, language },
    });

    if (existing) {
      await prisma.whatsAppTemplate.update({
        where: { id: existing.id },
        data: { category, body, variables },
      });
      updatedCount += 1;
    } else {
      await prisma.whatsAppTemplate.create({
        data: {
          name: `${friendlyName(metaTemplateName)} (Meta)`,
          metaTemplateName,
          language,
          category,
          body,
          variables,
          isSystem: false,
        },
      });
      createdCount += 1;
    }
  }

  return NextResponse.json({
    success: true,
    approvedCount: approved.length,
    createdCount,
    updatedCount,
  });
}
