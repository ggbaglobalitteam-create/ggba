require("dotenv").config();
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");

async function main() {
  console.log("=== Testing Agent Password Reset Workflow ===");

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  // 1. Locate an agent user
  const agentUser = await prisma.user.findFirst({
    where: { role: "AGENT" },
    include: { agent: true },
  });

  if (!agentUser) {
    throw new Error("No agent user found in database for testing.");
  }

  console.log(`Found agent: ${agentUser.firstName} ${agentUser.lastName} (${agentUser.email})`);
  console.log(`Agency: ${agentUser.agent?.companyName || "N/A"}`);

  // 2. Test Direct Password Reset Logic
  console.log("\n--- Testing Direct Temporary Password Reset ---");
  const tempPassword = `Ggba#${Math.floor(1000 + Math.random() * 9000)}!xk`;
  const hashedTemp = await bcrypt.hash(tempPassword, 10);

  await prisma.user.update({
    where: { id: agentUser.id },
    data: { password: hashedTemp },
  });

  const updatedUser = await prisma.user.findUnique({
    where: { id: agentUser.id },
    select: { password: true },
  });

  const match = await bcrypt.compare(tempPassword, updatedUser.password);
  console.log(`Direct password set to: ${tempPassword}`);
  console.log(`Password verification match: ${match ? "SUCCESS (Matched)" : "FAILED"}`);

  if (!match) throw new Error("Direct password verification failed!");

  // 3. Test Self-Service Token Generation & Confirmation
  console.log("\n--- Testing Self-Service Token & Confirmation Flow ---");
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

  // Clean old & insert new token
  await prisma.verificationToken.deleteMany({ where: { identifier: agentUser.email } });
  await prisma.verificationToken.create({
    data: {
      identifier: agentUser.email,
      token: tokenHash,
      expires,
    },
  });
  console.log(`Created VerificationToken for ${agentUser.email} (expires: ${expires.toISOString()})`);

  // Simulate token confirmation
  const record = await prisma.verificationToken.findFirst({
    where: {
      identifier: agentUser.email,
      token: tokenHash,
      expires: { gt: new Date() },
    },
  });

  if (!record) throw new Error("VerificationToken lookup failed!");
  console.log("Token lookup validated successfully!");

  const finalNewPassword = "AgentPermanent#2026!";
  const finalHashed = await bcrypt.hash(finalNewPassword, 10);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: agentUser.id },
      data: { password: finalHashed },
    }),
    prisma.verificationToken.deleteMany({
      where: { identifier: agentUser.email },
    }),
  ]);

  const finalUser = await prisma.user.findUnique({
    where: { id: agentUser.id },
    select: { password: true },
  });

  const finalMatch = await bcrypt.compare(finalNewPassword, finalUser.password);
  const remainingTokens = await prisma.verificationToken.count({ where: { identifier: agentUser.email } });

  console.log(`Final password verification match: ${finalMatch ? "SUCCESS (Matched)" : "FAILED"}`);
  console.log(`Remaining tokens after cleanup: ${remainingTokens} (Expected: 0)`);

  if (!finalMatch || remainingTokens !== 0) {
    throw new Error("Self-service reset confirmation test failed!");
  }

  // 4. Test Email Transmission via SMTP
  console.log("\n--- Testing Live SMTP Email Dispatch ---");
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
  const info = await transporter.sendMail({
    from: process.env.EMAIL_FROM ,
    to: targetEmails,
    subject: "[GGBA Test] Agent Password Reset System Verification",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; padding: 20px; border: 1px solid #E5E7EB; border-radius: 8px;">
        <h2 style="color: #0F1B2D; margin-top: 0;">GGBA Global — Password Reset Test</h2>
        <p>The password reset system has verified both reset modes successfully:</p>
        <ul>
          <li><strong>Direct Temporary Password</strong>: Verified with bcrypt.</li>
          <li><strong>Self-Service Token Flow</strong>: Token generated, validated, and cleaned up.</li>
        </ul>
        <p style="font-size: 13px; color: #6B7280;">Target Agent: ${agentUser.email}</p>
      </div>
    `,
  });

  console.log("Live confirmation email sent! Message ID:", info.messageId);

  await prisma.$disconnect();
  await pool.end();

  console.log("\n=== All Tests Passed Successfully! ===");
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
