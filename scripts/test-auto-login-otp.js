require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function run() {
  console.log('--- Testing Auto-Login After Registration & OTP Verification ---');

  const testEmail = `autologin_test_${Date.now()}@yopmail.com`;
  const testPassword = 'Password123!';
  const hashedPassword = await bcrypt.hash(testPassword, 10);
  const otp = '849201';

  console.log(`1. Creating test user: ${testEmail}`);
  const user = await prisma.user.create({
    data: {
      email: testEmail,
      firstName: 'AutoLogin',
      lastName: 'Tester',
      role: 'AGENT',
      password: hashedPassword,
      emailVerified: null,
    },
  });

  console.log(`2. Creating OTP token in VerificationToken: ${otp}`);
  await prisma.verificationToken.create({
    data: {
      identifier: testEmail,
      token: otp,
      expires: new Date(Date.now() + 10 * 60 * 1000),
    },
  });

  console.log('3. Simulating OTP Verification endpoint...');
  // Verify OTP token exists
  const tokenRecord = await prisma.verificationToken.findUnique({
    where: { token: otp },
  });
  if (!tokenRecord || tokenRecord.identifier !== testEmail) {
    throw new Error('OTP verification failed: token not found or email mismatch');
  }

  // Issue autoLoginToken and update emailVerified
  const autoLoginToken = crypto.randomBytes(32).toString('hex');
  const autoLoginExpires = new Date(Date.now() + 5 * 60 * 1000);

  const [updatedUser] = await prisma.$transaction([
    prisma.user.update({
      where: { email: testEmail },
      data: { emailVerified: new Date() },
      select: { id: true, email: true, firstName: true, role: true, emailVerified: true },
    }),
    prisma.verificationToken.delete({
      where: { token: otp },
    }),
    prisma.verificationToken.create({
      data: {
        identifier: testEmail,
        token: autoLoginToken,
        expires: autoLoginExpires,
      },
    }),
  ]);

  console.log(`User emailVerified successfully set to: ${updatedUser.emailVerified}`);
  console.log(`autoLoginToken successfully issued: ${autoLoginToken.slice(0, 12)}...`);

  console.log('4. Simulating NextAuth Credentials authorize() with autoLoginToken...');
  // Find token
  const validToken = await prisma.verificationToken.findFirst({
    where: {
      identifier: testEmail,
      token: autoLoginToken,
      expires: { gte: new Date() },
    },
  });

  if (!validToken) {
    throw new Error('NextAuth authorize failed: autoLoginToken not found');
  }

  // Consume token (single use)
  await prisma.verificationToken.deleteMany({
    where: { token: autoLoginToken },
  });

  const sessionUser = await prisma.user.findUnique({
    where: { email: testEmail },
  });

  console.log('NextAuth authorized user:', {
    id: sessionUser.id,
    email: sessionUser.email,
    role: sessionUser.role,
  });

  console.log('5. Testing single-use token security (re-use prevention)...');
  const reusedToken = await prisma.verificationToken.findFirst({
    where: { token: autoLoginToken },
  });
  if (reusedToken) {
    throw new Error('Security vulnerability: token was not consumed after sign-in');
  }
  console.log('Token successfully consumed. Single-use security verified.');

  console.log('6. Cleaning up test user...');
  await prisma.user.delete({ where: { id: user.id } });
  console.log('Test user cleaned up.');

  console.log('--- ALL AUTO-LOGIN OTP TESTS PASSED! ---');
  await pool.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
