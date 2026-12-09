const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { readFileSync, writeFileSync, mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  module._compile(compiled, filename);
};

const { createApplicationPdf } = require("../src/lib/pdf/applicationPdf.ts");
const { createAgentRegistrationPdf } = require("../src/lib/pdf/agentRegistrationPdf.ts");

function textOf(pdf) {
  const directory = mkdtempSync(join(tmpdir(), "ggba-pdf-text-"));
  try {
    const filename = join(directory, "form.pdf");
    writeFileSync(filename, pdf);
    const textFile = join(directory, "form.txt");
    execFileSync("pdftotext", ["-layout", filename, textFile], { stdio: "inherit" });
    return readFileSync(textFile, "utf8");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function test() {
  const timestamp = "2026-12-09T10:30:00.000Z";
  const longAnswer = Array.from({ length: 110 }, (_, index) => `Answer line ${String(index + 1).padStart(3, "0")}`).join("\n");
  const params = {
    applicationId: "fixture-client",
    purpose: "Student Visa",
    destinationCountry: "Georgia",
    submittedAtIso: timestamp,
    agency: "Example Agency",
    formData: {
      __submittedAt: timestamp, __furthestStep: 2, currentStep: 1,
      firstName: "Аліна", citizenship: "საქართველო", travelsWithFamily: false,
      yearsInBusiness: 0, travelHistory: [{ currentStep: "Retained nested detail", year: 2024 }],
      longAnswer, legacyReference: "LEGACY-TOKEN",
    },
    steps: [{
      title: "Personal profile",
      fields: [
        { name: "identity", label: "Identity and contact", type: "section-header" },
        { name: "firstName", label: "First name", type: "text" },
        { name: "citizenship", label: "Citizenship", type: "text" },
        { name: "travelsWithFamily", label: "Traveling with family", type: "checkbox" },
        { name: "yearsInBusiness", label: "Years in business", type: "number" },
        { name: "history", label: "Travel history and supporting information", type: "section-header" },
        { name: "travelHistory", label: "Travel record", type: "text" },
        { name: "longAnswer", label: "Extended answer", type: "textarea" },
      ],
    }],
  };
  const client = await createApplicationPdf(params);
  const clientText = textOf(client);
  assert.match(clientText, /Client application/);
  assert.match(clientText, /First name\s+Аліна/);
  assert.match(clientText, /Citizenship\s+საქართველო/);
  assert.match(clientText, /Traveling with family\s+No/);
  assert.match(clientText, /Years in business\s+0/);
  assert.match(clientText, /Identity and contact/);
  assert.match(clientText, /Retained nested detail/);
  assert.match(clientText, /Additional submitted information/);
  assert.match(clientText, /LEGACY-TOKEN/);
  assert.doesNotMatch(clientText, /__furthestStep|Prefilled Fields/);
  assert.ok((clientText.match(/Submitted details/g) || []).length >= 3);
  for (const line of longAnswer.split("\n")) assert.equal(clientText.split(line).length, 2, line);

  const agentClient = await createApplicationPdf({ ...params, submittedByAgent: true, formData: { firstName: "Ada" } });
  assert.match(textOf(agentClient), /Agent-submitted client application/);

  const agent = await createAgentRegistrationPdf({
    id: "fixture-agent", companyName: "Example Agency", status: "PENDING", createdAt: new Date(timestamp),
    address: "10 Example Street\nTbilisi", businessRegistrationNo: "BR-001", taxId: "PAN-002", directorId: "DIR-003",
    user: { firstName: "Ada", lastName: "Example", email: "ada@example.test", phone: "+995000000000", emailVerified: new Date(timestamp) },
    documents: [{ type: "BUSINESS_REGISTRATION", label: "Registration proof", fileName: "registration.pdf", status: "UPLOADED", createdAt: new Date(timestamp) }],
  });
  const agentText = textOf(agent);
  for (const value of [
    "Agent registration and KYC form", "Example Agency", "Ada", "ada@example.test", "+995000000000",
    "10 Example Street", "Tbilisi", "BR-001", "PAN-002", "DIR-003", "registration.pdf", "UPLOADED",
  ]) assert.ok(agentText.includes(value), value);

  const previewFolder = process.env.FORM_PDF_PREVIEW_DIR;
  if (previewFolder) {
    writeFileSync(join(previewFolder, "client.pdf"), client);
    writeFileSync(join(previewFolder, "agent.pdf"), agent);
  }
  console.log("Client and agent PDF content, columns and pagination passed.");
}
test().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
