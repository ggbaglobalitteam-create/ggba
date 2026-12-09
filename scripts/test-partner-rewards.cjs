const assert = require("node:assert/strict");
const { join } = require("node:path");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { execFileSync } = require("node:child_process");

const output = mkdtempSync(join(tmpdir(), "ggba-rewards-test-"));
try {
  execFileSync(process.execPath, [
    require.resolve("typescript/bin/tsc"),
    "src/lib/gamification/tiers.ts", "--module", "commonjs", "--skipLibCheck", "--outDir", output,
  ], { stdio: "inherit" });

  const { PARTNER_TIERS, hasCompleteDocuments, isPartnerApplication, membershipQuote } = require(join(output, "tiers.js"));
  const [associate, bronze] = PARTNER_TIERS;
  const now = new Date("2026-12-09T00:00:00Z");
  const active = { tier: associate.key, expiresAt: new Date("2027-12-09T00:00:00Z"), couponsUsed: 8, paidCoupons: 10 };

  assert.equal(membershipQuote(associate, null, now).paidCoupons, 10);
  const upgrade = membershipQuote(bronze, active, now);
  assert.equal(upgrade.amount, 200);
  assert.equal(upgrade.paidCoupons, 20);
  assert.equal(upgrade.expiresAt, active.expiresAt);
  assert.equal(membershipQuote(associate, active, now), null);
  assert.equal(membershipQuote(associate, active, active.expiresAt).bonusCoupons, 0);
  assert.equal(membershipQuote(associate, { ...active, couponsUsed: 10 }, active.expiresAt).bonusCoupons, 5);

  const checklist = [{ id: "passport", required: true }, { id: "reference", required: false }];
  const passport = { documentId: "passport", fileUrl: "private-passport", status: "UPLOADED" };
  assert.equal(hasCompleteDocuments(checklist, []), false);
  assert.equal(hasCompleteDocuments(checklist, [{ ...passport, fileUrl: null }]), false);
  assert.equal(hasCompleteDocuments(checklist, [{ ...passport, status: "REJECTED" }]), false);
  assert.equal(hasCompleteDocuments(checklist, [passport]), true);
  assert.equal(isPartnerApplication("Belarus", "Work Visa"), true);
  assert.equal(isPartnerApplication("Georgia", "Student Visa"), true);
  assert.equal(isPartnerApplication("Georgia", "Tourist Visa"), false);

  console.log("Partner rewards assertions passed.");
} finally {
  rmSync(output, { recursive: true, force: true });
}
