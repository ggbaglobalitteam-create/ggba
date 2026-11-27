require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function run() {
  console.log('--- Testing Web Visit Analytics DB Ingestion & Queries ---');

  const testVisits = [
    {
      visitorId: 'test_user_1',
      path: '/',
      referrer: 'https://google.com',
      ip: '109.205.18.xxx',
      country: 'Georgia',
      countryCode: 'GE',
      city: 'Tbilisi',
      region: 'Tbilisi',
      device: 'Desktop',
      browser: 'Chrome',
      os: 'macOS',
    },
    {
      visitorId: 'test_user_2',
      path: '/pages/georgia-visa',
      referrer: 'https://bing.com',
      ip: '49.36.120.xxx',
      country: 'India',
      countryCode: 'IN',
      city: 'Delhi',
      region: 'Delhi',
      device: 'Mobile',
      browser: 'Chrome',
      os: 'Android',
    },
    {
      visitorId: 'test_user_3',
      path: '/pages/georgia-business-setup',
      referrer: 'https://linkedin.com',
      ip: '194.29.130.xxx',
      country: 'Poland',
      countryCode: 'PL',
      city: 'Warsaw',
      region: 'Mazovia',
      device: 'Desktop',
      browser: 'Firefox',
      os: 'Windows',
    },
    {
      visitorId: 'test_user_4',
      path: '/pages/georgia-visa',
      referrer: '',
      ip: '94.200.15.xxx',
      country: 'United Arab Emirates',
      countryCode: 'AE',
      city: 'Dubai',
      region: 'Dubai',
      device: 'Mobile',
      browser: 'Safari',
      os: 'iOS',
    },
    {
      visitorId: 'test_user_1',
      path: '/portal/client',
      referrer: '',
      ip: '109.205.18.xxx',
      country: 'Georgia',
      countryCode: 'GE',
      city: 'Tbilisi',
      region: 'Tbilisi',
      device: 'Desktop',
      browser: 'Chrome',
      os: 'macOS',
    },
  ];

  console.log(`Inserting ${testVisits.length} sample web visit events...`);
  for (const v of testVisits) {
    await prisma.webVisit.create({ data: v });
  }
  console.log('Successfully inserted test visits.');

  // Test Aggregations
  const totalCount = await prisma.webVisit.count();
  console.log('Total visits in DB:', totalCount);

  const uniqueVisitors = await prisma.webVisit.findMany({
    distinct: ['visitorId'],
    select: { visitorId: true },
  });
  console.log('Distinct visitors count:', uniqueVisitors.length);

  const topCountries = await prisma.webVisit.groupBy({
    by: ['country', 'countryCode'],
    _count: { id: true },
    orderBy: { _count: { id: 'desc' } },
    take: 5,
  });
  console.log('Top countries:', topCountries);

  const topPages = await prisma.webVisit.groupBy({
    by: ['path'],
    _count: { id: true },
    orderBy: { _count: { id: 'desc' } },
    take: 5,
  });
  console.log('Top pages:', topPages);

  const devices = await prisma.webVisit.groupBy({
    by: ['device'],
    _count: { id: true },
  });
  console.log('Devices:', devices);

  console.log('--- Web Analytics Verification PASSED! ---');
  await pool.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
