import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionRole, jsonError, requireSession } from "@/lib/api/routeUtils";
import { prisma } from "@/lib/prisma";
import { metaRequest, metaUrl } from "@/lib/whatsapp/meta";
import { normalizeWhatsAppPhone } from "@/lib/whatsapp/policy";

const templateSchema = z.object({
  action: z.literal("template"),
  name: z.string().trim().min(1).max(100),
  metaTemplateName: z.string().regex(/^[a-z0-9_]+$/).max(100),
  language: z.string().regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/),
  variables: z.array(z.enum(["firstName", "portalUrl"])).max(10),
  isSystem: z.boolean().default(false),
});
const batchSchema = z.object({
  action: z.enum(["preview", "send"]),
  id: z.string().uuid(),
  templateId: z.string().min(1),
  audience: z.enum(["ALL_AGENTS", "APPROVED_AGENTS", "ALL_APPLICANTS"]),
});

async function admin() {
  const session = await requireSession();
  return getSessionRole(session) === "ADMIN" ? session : null;
}

export async function GET() {
  if (!(await admin())) return jsonError(403, "Forbidden");
  const [templates, campaigns, recent] = await Promise.all([
    prisma.whatsAppTemplate.findMany({ orderBy: { name: "asc" } }),
    prisma.bulkWhatsAppLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.whatsAppMessageLog.findMany({
      orderBy: { createdAt: "desc" }, take: 30,
      select: { id: true, status: true, templateName: true, createdAt: true, applicationId: true, error: true },
    }),
  ]);
  const counts = await prisma.whatsAppMessageLog.groupBy({
    by: ["bulkLogId", "status"],
    where: { bulkLogId: { in: campaigns.map((campaign) => campaign.id) } },
    _count: { _all: true },
  });
  return NextResponse.json({ templates, campaigns, counts, recent });
}

export async function POST(request: Request) {
  const session = await admin();
  if (!session) return jsonError(403, "Forbidden");
  const input = await request.json().catch(() => null);
  const mapped = templateSchema.safeParse(input);
  if (mapped.success) {
    const { action, ...mapping } = mapped.data;
    void action;
    const account = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ?? "";
    try {
      const url = new URL(metaUrl(account, "message_templates"));
      url.searchParams.set("name", mapping.metaTemplateName);
      url.searchParams.set("language", mapping.language);
      url.searchParams.set("fields", "name,language,category,status,components");
      const response = await metaRequest(url.href);
      const remote = Array.isArray(response.data?.data) && response.data.data.find(
        (item: { name: string; language: string }) => item.name === mapping.metaTemplateName && item.language === mapping.language,
      );
      if (!remote || !["UTILITY", "MARKETING"].includes(remote.category)) {
        return jsonError(422, "No matching utility or marketing template was returned by Meta.");
      }
      const body = remote.components?.find((item: { type: string }) => item.type === "BODY")?.text ?? "";
      const numbered = new Set(Array.from(String(body).matchAll(/\{\{(\d+)\}\}/g), (match) => match[1]));
      if (numbered.size !== mapping.variables.length || remote.components?.some(
        (item: { type: string; format?: string; buttons?: Array<{ url?: string }> }) =>
          (item.type === "HEADER" && (item.format !== "TEXT" || /\{\{/.test(JSON.stringify(item))))
          || item.buttons?.some((button) => button.url?.includes("{{")),
      )) return jsonError(422, "Select a template with compatible positional body variables and static buttons.");
      const existing = await prisma.whatsAppTemplate.findFirst({
        where: { name: mapping.name, metaTemplateName: mapping.metaTemplateName, language: mapping.language },
      });
      const data = { ...mapping, body, category: remote.category, approvalStatus: remote.status };
      const template = existing
        ? await prisma.whatsAppTemplate.update({ where: { id: existing.id }, data })
        : await prisma.whatsAppTemplate.create({ data });
      return NextResponse.json(template);
    } catch {
      return jsonError(503, "Unable to synchronize the template. Verify Meta configuration.");
    }
  }

  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) return jsonError(400, "Invalid WhatsApp operation.");
  const { action, id, templateId, audience } = parsed.data;
  const template = await prisma.whatsAppTemplate.findUnique({ where: { id: templateId } });
  if (!template || template.approvalStatus !== "APPROVED") return jsonError(409, "Choose a Meta-approved template.");
  const users = await prisma.user.findMany({
    where: {
      suspended: false, emailVerified: { not: null }, phone: { not: null },
      role: audience === "ALL_APPLICANTS" ? "APPLICANT" : "AGENT",
      ...(audience === "APPROVED_AGENTS" ? { agent: { status: "APPROVED" } } : {}),
    },
    select: { id: true, firstName: true, phone: true },
  });
  const consents = await prisma.whatsAppConsent.findMany({
    where: { purpose: template.category, granted: true },
    select: { userId: true, phone: true },
  });
  const allowed = new Set(consents.map((consent) => `${consent.userId}:${consent.phone}`));
  const recipients = new Map<string, (typeof users)[number]>();
  for (const user of users) {
    const phone = normalizeWhatsAppPhone(user.phone);
    if (phone && allowed.has(`${user.id}:${phone}`) && !recipients.has(phone)) recipients.set(phone, user);
  }
  if (action === "preview") return NextResponse.json({ eligible: recipients.size, excluded: users.length - recipients.size });
  if (process.env.WHATSAPP_ENABLED !== "true") return jsonError(503, "WhatsApp sends are disabled.");
  const limit = Number(process.env.WHATSAPP_CAMPAIGN_LIMIT ?? 0);
  if (!Number.isSafeInteger(limit) || limit < 1 || recipients.size === 0 || recipients.size > limit) {
    return jsonError(400, "Campaign has no eligible recipients or exceeds the configured recipient limit.");
  }
  const portalUrl = process.env.APP_URL ?? process.env.NEXTAUTH_URL;
  if (!portalUrl || template.variables.some((key) => !["firstName", "portalUrl"].includes(key))) {
    return jsonError(409, "The portal URL or template variables are not configured.");
  }
  const campaign = await prisma.$transaction(async (tx) => {
    const created = await tx.bulkWhatsAppLog.createMany({
      data: [{
        id, templateName: template.metaTemplateName, targetAudience: audience,
        status: "QUEUED", recipientCount: recipients.size, sentByEmail: session.user?.email,
      }],
      skipDuplicates: true,
    });
    if (created.count) {
      await tx.whatsAppMessageLog.createMany({
        data: Array.from(recipients, ([phone, user]) => ({
          userId: user.id, recipientPhone: phone, bulkLogId: id,
          dedupeKey: `CAMPAIGN:${id}:${phone}`,
          templateName: template.metaTemplateName, templateLanguage: template.language,
          purpose: template.category,
          parameters: template.variables.map((key) => key === "firstName" ? user.firstName : new URL("/portal", portalUrl).href),
        })),
      });
    }
    return tx.bulkWhatsAppLog.findUniqueOrThrow({ where: { id } });
  });
  return NextResponse.json(campaign, { status: 202 });
}

export async function PATCH(request: Request) {
  if (!(await admin())) return jsonError(403, "Forbidden");
  const parsed = z.object({ id: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid campaign.");
  const { id } = parsed.data;
  await prisma.$transaction([
    prisma.bulkWhatsAppLog.updateMany({ where: { id, status: "QUEUED" }, data: { status: "CANCELLED" } }),
    prisma.whatsAppMessageLog.updateMany({
      where: { bulkLogId: id, status: "QUEUED" }, data: { status: "SUPPRESSED" },
    }),
  ]);
  return NextResponse.json({ ok: true });
}
