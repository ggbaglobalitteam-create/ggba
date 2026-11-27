require("dotenv").config();
const nodemailer = require("nodemailer");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");

async function main() {
  console.log("=== Testing Admin Notification and Email System ===");

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  // 1. Verify admin user exists
  const admins = await prisma.user.findMany({ where: { role: "ADMIN" } });
  console.log("Found admin accounts:", admins.map((a) => a.email));
  if (admins.length === 0) {
    throw new Error("No admin account found in database!");
  }

  // 2. Insert test Notification for Admin
  console.log("Creating test in-database notification for admin...");
  const notif = await prisma.notification.create({
    data: {
      userId: admins[0].id,
      type: "SYSTEM",
      title: "Test Alert: New Agent Registered",
      body: "Agent Rahul Sharma (rahul.sharma@yopmail.com) submitted registration and documents.",
      isRead: false,
    },
  });
  console.log("Created notification ID:", notif.id);

  // 3. Query unread notifications for admin (simulating GET /api/notifications?unreadOnly=true)
  const unreadCount = await prisma.notification.count({
    where: { userId: admins[0].id, isRead: false },
  });
  console.log(`Admin unread notifications count: ${unreadCount}`);

  // 4. Test SMTP Transporter & Send Email
  console.log("Testing SMTP Transporter with configured credentials...");
  console.log("SMTP_HOST:", process.env.SMTP_HOST);
  console.log("SMTP_PORT:", process.env.SMTP_PORT);
  console.log("SMTP_USER:", process.env.SMTP_USER);

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT || 465),
    secure: Number(process.env.SMTP_PORT || 465) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const targetEmails = process.env.ADMIN_NOTIFY_EMAIL ;
  console.log(`Sending live notification email to: ${targetEmails}...`);

  const info = await transporter.sendMail({
    from: process.env.EMAIL_FROM ,
    to: targetEmails,
    subject: "[GGBA Admin Alert] Immediate Notification System Verification",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #E5E7EB; border-radius: 8px;">
        <div style="background-color: #0F1B2D; padding: 15px 20px; border-radius: 6px; color: #FFFFFF;">
          <h2 style="margin: 0; color: #C6A96A;">GGBA GLOBAL — Admin Alert System</h2>
        </div>
        <div style="padding: 20px 0;">
          <p style="font-size: 16px; color: #111827;"><strong>Immediate Notification Active</strong></p>
          <p style="color: #4B5563;">This email confirms that immediate notifications are enabled for:</p>
          <ul style="color: #4B5563;">
            <li>New Agent Registrations</li>
            <li>New Application Registrations</li>
            <li>Document Uploads (Application & Agent KYC)</li>
            <li>Application Form Submissions</li>
          </ul>
          <p style="color: #6B7280; font-size: 13px;">Dispatched to: <strong>jaspreet98cheema@gmail.com</strong> and <strong>support@ggbaglobal.com</strong></p>
        </div>
      </div>
    `,
  });

  console.log("Email sent successfully! MessageId:", info.messageId);

  await prisma.$disconnect();
  await pool.end();
  console.log("=== Verification Completed Successfully ===");
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
