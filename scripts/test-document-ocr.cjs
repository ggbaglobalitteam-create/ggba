const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createRequire } = require("node:module");
const { resolve } = require("node:path");
const ts = require("typescript");

function load(file) {
  const module = { exports: {} };
  const path = resolve(file);
  const source = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  new Function("require", "module", "exports", source)(createRequire(path), module, module.exports);
  return module.exports;
}

const { assessWithGemini } = load("src/lib/ocr/gemini.ts");
const { expiryStatus, isIdentityDocument } = load("src/lib/ocr/identity.ts");

async function test() {
  const pdf = Buffer.from("%PDF-1.4\n");
  const originalFetch = global.fetch;
  let output = { readability: "CLEAR", expiry: "2032-02-29" };
  let status = 200;
  global.fetch = async (url, request) => {
    assert.equal(new URL(url).hostname, "generativelanguage.googleapis.com");
    assert.equal(request.headers["x-goog-api-key"], "fixture-key");
    assert.equal(JSON.parse(request.body).contents[0].parts[1].inlineData.mimeType, "application/pdf");
    return Response.json({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(output) }] } }],
    }, { status });
  };
  try {
    const result = await assessWithGemini(pdf, "fixture-key");
    assert.equal(result.status, "ASSESSED");
    assert.equal(result.expiresOn.toISOString(), "2032-02-29T00:00:00.000Z");
    assert.equal(expiryStatus("2032-02-29", "2032-02-29"), "Expires today");
    assert.equal(expiryStatus("2032-02-29", "2032-03-01"), "Expired");
    output = { readability: "CLEAR", expiry: "2031-02-29" };
    await assert.rejects(assessWithGemini(pdf, "fixture-key"));
    output = { readability: "UNCLEAR", expiry: "2032-02-29" };
    const unclear = await assessWithGemini(pdf, "fixture-key");
    assert.equal(unclear.expiresOn, null);
    assert.equal(unclear.status, "REVIEW");
    output = { readability: "CLEAR", expiry: null };
    assert.equal((await assessWithGemini(pdf, "fixture-key")).status, "REVIEW");
    assert.equal(isIdentityDocument("sponsorId", "Sponsor ID"), true);
    assert.equal(isIdentityDocument("submitted-form-pdf", "Passport"), false);
    assert.equal(isIdentityDocument("bankStatement", "Bank Statement"), false);
    await assert.rejects(assessWithGemini(Buffer.from("<html>"), "fixture-key"), /Unsupported/);
    status = 403;
    await assert.rejects(assessWithGemini(pdf, "fixture-key"), /403/);
  } finally {
    global.fetch = originalFetch;
  }
  console.log("Document OCR checks passed.");
}

test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
