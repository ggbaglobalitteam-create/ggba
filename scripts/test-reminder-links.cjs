const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const messages = [];
const queued = [];
const notifications = [];
const old = new Date("2020-01-01T00:00Z");
const agent = { companyName: "<strong>Agency</strong>", user: { id: "agent", email: "agent@example.test", firstName: "Agent", suspended: false } };
const applications = [
  { id: "form-case", destinationCountry: "Georgia", status: "PENDING", formData: {}, updatedAt: old, agent, documents: [] },
  {
    id: "document-case", destinationCountry: "Belarus", status: "REQUIRES_INFO", formData: { __submittedAt: old.toISOString() },
    updatedAt: old, agent, documents: [{ status: "REJECTED" }],
  },
];

const mocks = new Map([
  ["@/lib/email/smtp", { sendEmail: async (message) => messages.push(message) }],
  ["@/lib/whatsapp/queue", { queueWhatsAppUpdate: async (message) => queued.push(message) }],
  ["@/lib/notifications", { createNotifications: async (_db, items) => notifications.push(...items) }],
  ["@/lib/prisma", { prisma: {
    application: { findMany: async () => applications },
    reminderLog: { findMany: async () => [], createMany: async () => ({ count: 1 }), update: async () => ({}) },
  } }],
]);

require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};
const originalRequire = Module.prototype.require;
Module.prototype.require = function (name) {
  if (mocks.has(name)) return mocks.get(name);
  return originalRequire.call(this, name.startsWith("@/") ? path.resolve("src", name.slice(2)) : name);
};

const { runPendingWorkReminders } = require("../src/lib/reminders/runner.ts");
const { getReminderConfig, summarizePendingApplication } = require("../src/lib/reminders/rules.ts");
const { sendPendingWorkReminderEmail } = require("../src/lib/email/reminderEmails.ts");
const { agentDocumentUploadPath } = require("../src/lib/reminders/links.ts");
const { getSafePortalRedirect } = require("../src/lib/portalRedirect.ts");

async function test() {
  process.env.NEXTAUTH_URL = "https://example.test/";
  const upload = agentDocumentUploadPath("document-case");
  assert.equal(agentDocumentUploadPath("a/b"), "/portal/agent/upload-documents/a%2Fb");
  assert.equal(getSafePortalRedirect(upload), upload);
  assert.equal(getSafePortalRedirect("/portal/institution"), "/portal/institution");
  assert.equal(getSafePortalRedirect("https://other.test/portal/agent"), null);
  assert.equal(getSafePortalRedirect("/portal/%2e%2e/other"), null);
  assert.equal(getSafePortalRedirect(upload + "?from=reminder"), upload + "?from=reminder");

  const config = getReminderConfig({});
  const result = await runPendingWorkReminders(config, false);
  assert.equal(result.sent, 1);
  assert.equal(queued[0].path, upload);
  assert.equal(queued[0].applicationId, "document-case");
  assert.equal(notifications[0].applicationId, "document-case");

  const [summary] = messages;
  for (const id of ["form-case", "document-case"]) {
    const url = "https://example.test" + agentDocumentUploadPath(id);
    assert.ok(summary.html.includes(`href="${url}"`));
    assert.ok(summary.text.includes(url));
  }
  assert.ok(summary.html.includes("&lt;strong&gt;Agency&lt;/strong&gt;"));
  assert.ok(!summary.html.includes("<strong>Agency</strong>"));

  await sendPendingWorkReminderEmail({
    to: agent.user.email,
    applications: [summarizePendingApplication({ ...applications[1], reference: "document-case" })],
    totalCount: 1,
    shownCount: 1,
  });
  assert.ok(messages[1].html.includes(`href="https://example.test${upload}"`));
  assert.ok(messages[1].text.includes(`Upload documents: https://example.test${upload}`));
  console.log("Reminder links passed for email, WhatsApp, portal notifications, and post-login routing.");
}

test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
