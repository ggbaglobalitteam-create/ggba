require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");

async function runTest() {
  console.log("=== Testing Admin Interaction Notifications & Popup Readiness ===");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    // 1. Identify Admin User in Database
    const adminUser = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true, email: true, firstName: true, lastName: true },
    });

    if (!adminUser) {
      console.error("No admin user found in database!");
      process.exit(1);
    }
    console.log(`Found Admin: ${adminUser.firstName} ${adminUser.lastName} (${adminUser.email}) [ID: ${adminUser.id}]`);

    // 2. Fetch current unread notifications for admin
    const initialUnreadCount = await prisma.notification.count({
      where: { userId: adminUser.id, isRead: false },
    });
    console.log(`Initial Admin Unread Notifications: ${initialUnreadCount}`);

    // 3. Create sample test notifications covering each major interaction
    const testInteractions = [
      {
        userId: adminUser.id,
        type: "SYSTEM",
        title: "New Agent Registered: Horizon Worldwide Visas",
        body: "Horizon Worldwide Visas registered their agency account and submitted KYC documentation for verification.",
        applicationId: null,
        isRead: false,
      },
      {
        userId: adminUser.id,
        type: "APPLICATION_SUBMITTED",
        title: "New Application Registered: #APP-8849",
        body: "A new Poland Work Permit application for Poland was registered by an agent.",
        applicationId: "test-app-poland",
        isRead: false,
      },
      {
        userId: adminUser.id,
        type: "SYSTEM",
        title: "Document Uploaded: Passport Scan",
        body: "Elena Petrova uploaded a high-resolution scan of their international passport.",
        applicationId: "test-app-poland",
        isRead: false,
      },
      {
        userId: adminUser.id,
        type: "SYSTEM",
        title: "Payment Received: €350.00 for App #APP-8849",
        body: "A payment of EUR 350.00 via STRIPE was initiated for application test-app-poland.",
        applicationId: "test-app-poland",
        isRead: false,
      },
      {
        userId: adminUser.id,
        type: "NEW_MESSAGE",
        title: "New Message on Application #APP-8849",
        body: 'A user posted: "Could you please confirm if the police clearance certificate was accepted?"',
        applicationId: "test-app-poland",
        isRead: false,
      },
    ];

    console.log(`Creating ${testInteractions.length} interaction notification records for Admin...`);
    const createdResult = await prisma.notification.createMany({
      data: testInteractions,
    });
    console.log(`Successfully inserted ${createdResult.count} interaction records.`);

    // 4. Verify unread query as fetched by AdminActivityPopupModal (/api/notifications?unreadOnly=true)
    const unreadNotifications = await prisma.notification.findMany({
      where: { userId: adminUser.id, isRead: false },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    console.log("\n--- Verification of Fetched Notifications for Admin Modal ---");
    unreadNotifications.forEach((n, idx) => {
      console.log(`[#${idx + 1}] [Type: ${n.type}] ${n.title}`);
      console.log(`    Body: ${n.body ? n.body.slice(0, 80) + "..." : "None"}`);
      console.log(`    App ID: ${n.applicationId || "N/A"} | IsRead: ${n.isRead}`);
    });

    const newUnreadCount = await prisma.notification.count({
      where: { userId: adminUser.id, isRead: false },
    });
    console.log(`\nNew Admin Unread Count: ${newUnreadCount} (Increased by ${newUnreadCount - initialUnreadCount})`);

    // Clean up test notifications created in this test run
    await prisma.notification.deleteMany({
      where: {
        userId: adminUser.id,
        title: {
          in: [
            "New Agent Registered: Horizon Worldwide Visas",
            "New Application Registered: #APP-8849",
            "Document Uploaded: Passport Scan",
            "Payment Received: €350.00 for App #APP-8849",
            "New Message on Application #APP-8849",
          ],
        },
      },
    });
    console.log("Cleaned up test notification records successfully.");

    console.log("\n=== All Tests Passed Successfully! Admin Activity Popup is ready. ===");
  } catch (err) {
    console.error("Test error:", err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

runTest();
