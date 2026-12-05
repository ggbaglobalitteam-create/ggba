"use client";

import { FormEvent, useEffect, useState } from "react";
import { PortalDashboardLayout } from "@/components/portal/PortalDashboardLayout";
import CaseAssignments from "@/components/portal/CaseAssignments";
import { Button } from "@/components/portal/Button";
import { BookOpen } from "lucide-react";

type Course = { id: string; title: string; description: string | null; active: boolean };
type Institution = { id: string; name: string; country: string; courses: Course[] };

export default function InstitutionPage() {
  const [items, setItems] = useState<Institution[]>();
  const [editing, setEditing] = useState<Course>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    const res = await fetch("/api/institution");
    if (!res.ok) throw new Error("Could not load institutions.");
    setItems((await res.json()).items);
  }
  useEffect(() => { load().catch((failure: Error) => setError(failure.message)); }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/institution", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: fields.get("id") || undefined, organizationId: fields.get("organization"),
          title: fields.get("title"), description: fields.get("description"), active: fields.get("active") === "on" }),
      });
      if (!response.ok) throw new Error((await response.json()).error || "Could not save course.");
      form.reset(); setEditing(undefined); await load();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not save course."); }
    finally { setBusy(false); }
  }

  return <PortalDashboardLayout roleTitle="Institution" navigation={[{ title: "Institution portal", href: "/portal/institution", icon: <BookOpen /> }]}>
    <main className="space-y-5">
      <h1 className="text-2xl font-bold">Institution portal</h1>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!items && !error && <p role="status">Loading institutions…</p>}
      {items?.length === 0 && <p>Your account has no institution membership. Contact a GGBA administrator for access.</p>}
      {items?.map((institution) => <section key={institution.id} className="space-y-3 rounded-xl border bg-white p-5">
        <h2 className="text-lg font-semibold">{institution.name} · {institution.country}</h2>
        <form onSubmit={save} key={institution.courses.some((course) => course.id === editing?.id) ? editing?.id : "new"} className="space-y-2">
          <input type="hidden" name="organization" value={institution.id} />
          {(() => {
            const course = institution.courses.find((item) => item.id === editing?.id);
            return <>
              <input type="hidden" name="id" value={course?.id || ""} />
              <label className="block text-sm font-medium text-gray-700">Course title
                <input name="title" defaultValue={course?.title} required className="form-control mt-1" />
              </label>
              <label className="block text-sm font-medium text-gray-700">Description
                <textarea name="description" defaultValue={course?.description || ""} className="form-control form-textarea mt-1" />
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700"><input name="active" type="checkbox" className="form-checkbox" defaultChecked={course?.active ?? true} /> Active course</label>
              <Button type="submit" disabled={busy}>Save course</Button>
              {course && <Button onClick={() => setEditing(undefined)}>Cancel edit</Button>}
            </>;
          })()}
        </form>
        {institution.courses.length === 0 && <p>No courses added.</p>}
        {institution.courses.map((course) => <div key={course.id} className="flex items-center justify-between border-t py-2">
          <p>{course.title} · {course.active ? "Active" : "Inactive"}</p><Button onClick={() => setEditing(course)}>Edit</Button>
        </div>)}
      </section>)}
      {!!items?.length && <CaseAssignments />}
    </main>
  </PortalDashboardLayout>;
}
