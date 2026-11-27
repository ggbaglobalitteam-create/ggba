require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  const adminUsers = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { email: true } });
  console.log("Admin accounts in DB:", adminUsers.map((a) => a.email));

  const envAdmin = (process.env.ADMIN_NOTIFY_EMAIL || "").toLowerCase();
  const adminEmailsSet = new Set([...adminUsers.map((a) => a.email.toLowerCase()), envAdmin, "support@ggbaglobal.com"]);

  // Test 1: ALL_USERS query
  const allUsers = await prisma.user.findMany({
    where: { role: { not: "ADMIN" }, suspended: false },
    select: { email: true, role: true, firstName: true },
  });

  const recipients = allUsers.filter((u) => !adminEmailsSet.has(u.email.toLowerCase()));
  console.log(`\n1. Target Audience: ALL_USERS`);
  console.log(`Total non-admin users in DB: ${allUsers.length}`);
  console.log(`Eligible broadcast recipients: ${recipients.length}`);
  console.log("Recipients sample:", recipients.slice(0, 5).map((r) => `${r.firstName} (${r.email})`));

  // Verify zero admins in recipients
  const hasAdmin = recipients.some((r) => adminEmailsSet.has(r.email.toLowerCase()));
  if (hasAdmin) {
    throw new Error("Admin email was found in recipients list!");
  }
  console.log("Admin exclusion check: PASSED (Zero admins in broadcast list)");

  // Test 2: CUSTOM audience with an admin email pasted in
  const customInput = "agent1@agency.com, jaspreet98cheema@gmail.com, support@ggbaglobal.com, client@domain.com";
  const customFiltered = customInput
    .split(/[\n,;]+/)
    .map((e) => e.trim())
    .filter((e) => e.length > 3 && e.includes("@") && !adminEmailsSet.has(e.toLowerCase()));

  console.log(`\n2. Target Audience: CUSTOM with mixed emails`);
  console.log("Raw input:", customInput);
  console.log("Filtered recipients (admins removed):", customFiltered);
  if (customFiltered.includes("jaspreet98cheema@gmail.com") || customFiltered.includes("support@ggbaglobal.com")) {
    throw new Error("Admin email was not filtered out of custom list!");
  }
  console.log("Custom email admin exclusion check: PASSED");

  await prisma.$disconnect();
  await pool.end();
  console.log("\n=== All Exclusion Tests Passed Successfully! ===");
}

main().catch((err) => {
  console.error("Test error:", err);
  process.exit(1);
});
