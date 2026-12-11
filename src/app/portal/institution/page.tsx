"use client";

import { FormEvent, useEffect, useState } from "react";
import { PortalDashboardLayout } from "@/components/portal/PortalDashboardLayout";
import CaseAssignments from "@/components/portal/CaseAssignments";
import { Button } from "@/components/portal/Button";
import { BookOpen, FileStack } from "lucide-react";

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

  return <PortalDashboardLayout roleTitle="Institution" navigation={[
    { title: "Assigned applications", href: "/portal/institution#applications", icon: <FileStack /> },
    { title: "Courses", href: "/portal/institution#courses", icon: <BookOpen /> },
  ]}>
    <section className="space-y-5">
      <h1 className="text-2xl font-bold">Institution portal</h1>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!items && !error && <p role="status">Loading institutions…</p>}
      {items?.length === 0 && <p>Your account has no institution membership. Contact a GGBA administrator for access.</p>}
      {!!items?.length && <section id="applications" className="scroll-mt-24"><CaseAssignments institution /></section>}
      {!!items?.length && <section id="courses" className="scroll-mt-24 space-y-4">
        <h2 className="text-lg font-semibold text-[#0F1B2D]">Courses</h2>
        {items.map((institution) => {
          const course = institution.courses.find((item) => item.id === editing?.id);
          return (
            <section key={institution.id} className="space-y-3 rounded-xl border bg-white p-5">
              <h3 className="text-base font-semibold">{institution.name} · {institution.country}</h3>
              <form onSubmit={save} key={course?.id ?? "new"} className="space-y-2">
                <input type="hidden" name="organization" value={institution.id} />
                <input type="hidden" name="id" value={course?.id || ""} />
                <label className="block text-sm font-medium text-gray-700">Course title
                  <input name="title" defaultValue={course?.title} required maxLength={150} className="form-control mt-1" />
                </label>
                <label className="block text-sm font-medium text-gray-700">Description
                  <textarea name="description" defaultValue={course?.description || ""} maxLength={3000} className="form-control form-textarea mt-1" />
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input name="active" type="checkbox" className="form-checkbox" defaultChecked={course?.active ?? true} /> Active course
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={busy}>{course ? "Save changes" : "Add course"}</Button>
                  {course && <Button type="button" variant="outline" onClick={() => setEditing(undefined)}>Cancel edit</Button>}
                </div>
              </form>
              {institution.courses.length === 0 && <p className="text-sm text-gray-600">No courses added.</p>}
              {institution.courses.map((course) => (
                <div key={course.id} className="flex items-start justify-between gap-3 border-t py-2">
                  <div>
                    <p className="font-medium">{course.title} · {course.active ? "Active" : "Inactive"}</p>
                    {course.description && <p className="text-sm text-gray-600">{course.description}</p>}
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => setEditing(course)}>Edit</Button>
                </div>
              ))}
            </section>
          );
        })}
      </section>}
    </section>
  </PortalDashboardLayout>;
}
