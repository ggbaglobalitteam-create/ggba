require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function run() {
  console.log('--- Testing User Profile & Avatar Management ---');

  const testEmail = `profile_test_${Date.now()}@yopmail.com`;
  const initialPassword = 'OldPassword123!';
  const hashedPassword = await bcrypt.hash(initialPassword, 10);
  const sampleAvatarUrl =
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="%230F1B2D"/></svg>';

  console.log(`1. Creating test agent user: ${testEmail}`);
  const user = await prisma.user.create({
    data: {
      email: testEmail,
      firstName: 'Viktor',
      lastName: 'Navorski',
      phone: '+995555123456',
      role: 'AGENT',
      password: hashedPassword,
      avatar: null,
      agent: {
        create: {
          companyName: 'Krakhozia Travel Agency',
          address: 'Terminal 4, JFK International',
          businessRegistrationNo: 'KRK-9921',
          taxId: 'TAX-KRK-1',
          directorId: 'DIR-007',
          status: 'PENDING',
        },
      },
    },
    include: { agent: true },
  });

  console.log('Created user ID:', user.id, 'with Agent ID:', user.agent?.id);

  console.log('2. Updating avatar picture and personal information...');
  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      avatar: sampleAvatarUrl,
      firstName: 'Viktor Updated',
      phone: '+995555999888',
    },
  });

  if (!updatedUser.avatar || updatedUser.avatar !== sampleAvatarUrl) {
    throw new Error('Avatar was not saved properly in User model');
  }
  console.log('Avatar successfully saved. Avatar preview length:', updatedUser.avatar.length);
  console.log('Updated user name:', updatedUser.firstName);

  console.log('3. Updating Agent business credentials...');
  const updatedAgent = await prisma.agent.update({
    where: { userId: user.id },
    data: {
      companyName: 'Krakhozia Global Consulting Ltd.',
      taxId: 'TAX-KRK-UPDATED',
    },
  });
  console.log('Updated agent company:', updatedAgent.companyName);

  console.log('4. Testing Password Change validation...');
  const isOldValid = await bcrypt.compare(initialPassword, user.password);
  if (!isOldValid) {
    throw new Error('Initial password verification failed');
  }

  const newPassword = 'NewSecretPassword456!';
  const newHashed = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { password: newHashed },
  });

  const isNewValid = await bcrypt.compare(newPassword, (await prisma.user.findUnique({ where: { id: user.id } })).password);
  if (!isNewValid) {
    throw new Error('New password verification failed');
  }
  console.log('Password change successfully validated and updated.');

  console.log('5. Testing Avatar removal / reset to initials...');
  const resetUser = await prisma.user.update({
    where: { id: user.id },
    data: { avatar: null },
  });
  if (resetUser.avatar !== null) {
    throw new Error('Failed to reset avatar to null');
  }
  console.log('Avatar successfully reset to null (initials mode).');

  console.log('6. Cleaning up test user...');
  await prisma.user.delete({ where: { id: user.id } });
  console.log('Test user cleanly deleted.');

  console.log('--- ALL USER PROFILE & AVATAR TESTS PASSED! ---');
  await pool.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
