const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");

function load(file) {
  const compiled = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const bindings = { exports: {} };
  new Function("require", "module", "exports", compiled)(require, bindings, bindings.exports);
  return bindings.exports;
}

const { summarizeAgentFunnel } = load("src/lib/analytics/agentFunnel.ts");
const { agentFunnelEvent, agentCancellationEvent, summarizeAgentActivity } = load("src/lib/analytics/agentFunnelEvents.ts");
const recent = new Date("2026-12-08T00:00Z");
const old = new Date("2026-11-20T00:00Z");
const cutoff = new Date("2026-12-02T00:00Z");
const application = { id: "a", visaConfigKey: "student", formData: {}, status: "PENDING", updatedAt: old, documents: [], payments: [], appointments: [] };
const submitted = { __submittedAt: old.toISOString() };
const passport = { documentId: "passport", status: "UPLOADED", fileUrl: "private", updatedAt: recent };
const config = {
  student: { formSteps: ["Personal details", "Review and submit"], requiredDocuments: ["passport"], afterSubmission: ["documents", "appointment", "payment"] },
  simple: { formSteps: ["Review and submit"], requiredDocuments: [], afterSubmission: [] },
};
const [cohort, simple] = summarizeAgentFunnel([
  application,
  { ...application, formData: { currentStep: 0, __furthestStep: 1 } },
  { ...application, formData: submitted, documents: [{ ...passport, documentId: "submitted-form-pdf", updatedAt: old }] },
  { ...application, formData: submitted, documents: [passport] },
  { ...application, formData: submitted, documents: [passport], appointments: [{ createdAt: old }], payments: [{ status: "FAILED", createdAt: old }] },
  { ...application, formData: submitted, documents: [passport], appointments: [{ createdAt: old }], payments: [{ status: "PENDING", createdAt: old }] },
  { ...application, status: "REJECTED" },
  { ...application, visaConfigKey: "simple", formData: submitted },
], config, cutoff);

assert.deepEqual(cohort.steps.map(({ reached, advanced, inProgress, stalled, closed }) => [reached, advanced, inProgress, stalled, closed]), [
  [7, 5, 0, 1, 1],
  [5, 4, 0, 1, 0],
  [4, 3, 0, 1, 0],
  [3, 2, 1, 0, 0],
  [2, 1, 1, 0, 0],
]);
assert.equal(cohort.completed, 1);
assert.equal(simple.completed, 1);

const attemptId = "bf23c494-035a-49fc-96e5-1327cf19e80d";
const event = (kind, properties, date = old, userId = "agent") => ({
  name: agentFunnelEvent, userId, properties: { kind, ...properties }, createdAt: date,
});
const validation = event("blocked", { applicationId: "a", reason: "FORM_VALIDATION", step: 1 });
const result = summarizeAgentActivity([
  event("draft_created", { attemptId }),
  event("gateway_opened", { attemptId }, recent),
  event("gateway_opened", { attemptId }),
  event("gateway_opened", { attemptId }, old, "another-agent"),
  validation,
  { ...validation, createdAt: recent },
  event("blocked", { applicationId: "unknown", reason: "FORM_VALIDATION" }),
  { name: agentCancellationEvent, userId: "agent", properties: { visaConfigKey: "student", step: 0 }, createdAt: recent },
], new Map([["a", application]]), config, cutoff);
assert.deepEqual(result.gateway, { opened: 2, converted: 1, stalled: 1, inProgress: 0 });
assert.deepEqual(result.blockers, [{ label: "Form validation · Review and submit", count: 1 }]);
assert.deepEqual(result.cancellations, [{ label: "Personal details", count: 1 }]);
assert.equal(summarizeAgentFunnel([application], config, cutoff, result.latestBlocker)[0].steps[0].inProgress, 1);
console.log("Agent funnel assertions passed.");
