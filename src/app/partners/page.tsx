import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PartnersPage({ searchParams }: { searchParams: { country?: string } }) {
  const items = await prisma.organization.findMany({
    where: { published: true },
    select: { id: true, name: true, country: true, kind: true, description: true, website: true, imageUrl: true },
    orderBy: [{ country: "asc" }, { name: "asc" }],
  });
  const countries = Array.from(new Set(items.map((item) => item.country)));
  const filtered = searchParams.country ? items.filter((item) => item.country === searchParams.country) : items;
  return <main className="mx-auto min-h-screen max-w-6xl px-6 pb-12 pt-32">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-4xl font-bold">Institutions and trusted partners</h1>
      <Link href="/portal/login?from=%2Fportal%2Finstitution" className="rounded-lg bg-[#0F1B2D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#16304f]">
        Institution sign-in
      </Link>
    </header>
    <nav aria-label="Filter by country" className="my-6 flex flex-wrap gap-3">
      <Link href="/partners" className="underline">All countries</Link>
      {countries.map((country) => <Link key={country} href={`/partners?country=${encodeURIComponent(country)}`} className="underline">{country}</Link>)}
    </nav>
    {filtered.length === 0 && <p>No organizations are published for this selection.</p>}
    <div className="grid gap-5 md:grid-cols-3">
      {filtered.map((item) => <article key={item.id} className="space-y-2 rounded-xl border bg-white p-5">
        {item.imageUrl && <img src={item.imageUrl} width={240} height={120} alt="" className="h-28 w-full object-contain" />}
        <p className="text-sm">{item.country} · {item.kind === "INSTITUTION" ? "Institution" : "Trusted partner"}</p>
        <h2 className="text-xl font-semibold">{item.name}</h2>
        {item.description && <p>{item.description}</p>}
        {item.website && <a href={item.website} rel="noopener noreferrer" target="_blank" className="underline">Visit website</a>}
      </article>)}
    </div>
  </main>;
}
