import "dotenv/config";

import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");

const pool = new Pool({ connectionString, max: 1, allowExitOnIdle: true });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  const file = new URL("../src/lib/ai/faqSeed.json", import.meta.url);
  const entries = JSON.parse(await readFile(file, "utf8"));

  let created = 0;
  let updated = 0;

  for (const entry of entries) {
    const existing = await prisma.faqItem.findUnique({
      where: { question_audience: { question: entry.question, audience: entry.audience } },
      select: { id: true },
    });

    const data = {
      question: entry.question,
      answer: entry.answer,
      keywords: entry.keywords,
      links: entry.links,
      audience: entry.audience,
      category: entry.category,
      isPublished: true,
      sortOrder: entry.sortOrder,
    };

    if (existing) {
      await prisma.faqItem.update({ where: { id: existing.id }, data });
      updated += 1;
    } else {
      await prisma.faqItem.create({ data: { ...data, id: entry.id } });
      created += 1;
    }
  }

  console.log(`FAQ seed complete: ${created} created, ${updated} updated.`);
}

main()
  .catch((error) => {
    console.error("[seed-faq]", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
