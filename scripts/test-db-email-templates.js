require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");

async function main() {
  console.log("=== Testing Database-Stored Templates & Env-Based Admin Email ===");

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  // 1. Verify environment email variables
  console.log("\n1. Checking Environment Email Configuration...");
  const envAdminEmail = process.env.ADMIN_NOTIFY_EMAIL || process.env.SMTP_USER;
  console.log("ADMIN_NOTIFY_EMAIL from .env:", process.env.ADMIN_NOTIFY_EMAIL);
  console.log("ENABLE_PRODUCTION_SUPPORT_EMAIL:", process.env.ENABLE_PRODUCTION_SUPPORT_EMAIL);
  if (!envAdminEmail) {
    throw new Error("ADMIN_NOTIFY_EMAIL or SMTP_USER must be defined in .env!");
  }
  console.log("Env admin email resolution: PASSED ->", envAdminEmail);

  // 2. Test seeding default templates into DB
  console.log("\n2. Checking and Seeding Default Templates into PostgreSQL...");
  const initialCount = await prisma.emailTemplate.count();
  console.log(`Current templates in PostgreSQL: ${initialCount}`);

  const SEED_TEMPLATES = [
    {
      name: "Agent Operational & Policy Update",
      category: "ANNOUNCEMENT",
      subject: "[GGBA Global] Important Operational & Policy Update for Registered Partners",
      body: "Dear {{name}},\n\nOperational updates regarding visa processing at GGBA Global...",
    },
    {
      name: "Outstanding Documents & KYC Reminder",
      category: "REMINDER",
      subject: "[Action Required] Outstanding Documents for Your GGBA Global Submissions",
      body: "Dear {{name}},\n\nPlease submit outstanding documents...",
    },
    {
      name: "New Visa Category & Destination Launch",
      category: "MARKETING",
      subject: "[New Opportunity] Announcing New Visa & Immigration Programs at GGBA Global",
      body: "Dear {{name}},\n\nNew visa programs are now open...",
    },
  ];

  for (const tpl of SEED_TEMPLATES) {
    const existing = await prisma.emailTemplate.findFirst({
      where: { name: tpl.name },
    });
    if (!existing) {
      const created = await prisma.emailTemplate.create({
        data: {
          name: tpl.name,
          category: tpl.category,
          subject: tpl.subject,
          body: tpl.body,
          isSystem: false,
        },
      });
      console.log(`Seeded into DB: "${created.name}" (ID: ${created.id})`);
    } else {
      console.log(`Already in DB: "${existing.name}" (ID: ${existing.id})`);
    }
  }

  // 3. Test editing any template in the database
  console.log("\n3. Testing Template Editing in Database...");
  const templateToEdit = await prisma.emailTemplate.findFirst({
    where: { name: "Agent Operational & Policy Update" },
  });
  if (!templateToEdit) {
    throw new Error("Target template not found in database!");
  }

  const originalSubject = templateToEdit.subject;
  const updated = await prisma.emailTemplate.update({
    where: { id: templateToEdit.id },
    data: {
      subject: "[Updated via Admin] Operational & Policy Changes 2026",
    },
  });
  console.log(`Updated template ID: ${updated.id}`);
  console.log(`New Subject in DB: "${updated.subject}"`);
  if (!updated.subject.includes("[Updated via Admin]")) {
    throw new Error("Template edit in DB failed!");
  }
  console.log("Database template edit verification: PASSED");

  // Revert subject back
  await prisma.emailTemplate.update({
    where: { id: templateToEdit.id },
    data: { subject: originalSubject },
  });
  console.log("Reverted subject to original: PASSED");

  // 4. Test BulkEmailLog with env admin email (never session.user.email)
  console.log("\n4. Testing BulkEmailLog Dispatched By Env Email...");
  const testLog = await prisma.bulkEmailLog.create({
    data: {
      subject: "Test Campaign for Verification",
      targetAudience: "ALL_AGENTS",
      recipientCount: 1,
      sentCount: 1,
      status: "SENT",
      sentByEmail: envAdminEmail, // strictly from env
    },
  });
  console.log(`BulkEmailLog recorded with sentByEmail: "${testLog.sentByEmail}"`);
  if (testLog.sentByEmail !== envAdminEmail) {
    throw new Error(`Expected sentByEmail to be ${envAdminEmail}, got ${testLog.sentByEmail}`);
  }
  await prisma.bulkEmailLog.delete({ where: { id: testLog.id } });
  console.log("BulkEmailLog verification: PASSED");

  await prisma.$disconnect();
  await pool.end();
  console.log("\n=== All Tests Passed Successfully! ===");
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
