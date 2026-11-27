require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function check() {
  const res = await pool.query(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'User' AND column_name = 'avatar';
  `);
  console.log('Result for avatar column in DB:', res.rows);

  if (res.rows.length === 0) {
    console.log('Column avatar does NOT exist in DB yet. Adding it now...');
    await pool.query(`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "avatar" TEXT;`);
    console.log('ALTER TABLE "User" ADD COLUMN "avatar" TEXT executed successfully.');
  } else {
    console.log('Column avatar ALREADY EXISTS in DB with type:', res.rows[0].data_type);
  }
  await pool.end();
}

check().catch((err) => {
  console.error(err);
  pool.end();
  process.exit(1);
});
