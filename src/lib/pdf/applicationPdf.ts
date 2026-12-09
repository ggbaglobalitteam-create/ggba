import type { StepConfig } from "@/types/visa";
import { createFormPdf, displayFormValue, type FormPdfRow, type FormPdfSection } from "./formPdf";

const internalFields = new Set(["__submittedAt", "__furthestStep", "currentStep", "prefilledFields"]);

function labelFor(key: string) {
  return key.replace(/[_-]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());
}

function rowsFor(label: string, value: unknown): FormPdfRow[] {
  if (Array.isArray(value)) {
    return value.length ? value.flatMap((entry, index) => rowsFor(`${label} ${index + 1}`, entry)) : [[label, "None"]];
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    return entries.length ? entries.flatMap(([key, entry]) => rowsFor(`${label} / ${labelFor(key)}`, entry)) : [[label, "—"]];
  }
  return [[label, displayFormValue(value)]];
}

export function createApplicationPdf(params: {
  applicationId: string;
  purpose: string;
  destinationCountry: string;
  submittedAtIso: string;
  formData: unknown;
  steps?: StepConfig[];
  agency?: string | null;
  submittedByAgent?: boolean;
}): Promise<Buffer> {
  const metadata: FormPdfRow[] = [
    ["Application reference", params.applicationId],
    ["Destination", params.destinationCountry],
    ["Purpose", params.purpose],
    ["Submitted", params.submittedAtIso],
  ];
  if (params.agency) metadata.push(["Registered agency", params.agency]);
  const sections: FormPdfSection[] = [{ title: "Application details", groups: [{ rows: metadata }] }];

  const answers = params.formData && typeof params.formData === "object" && !Array.isArray(params.formData)
    ? Object.entries(params.formData).filter(([key]) => !internalFields.has(key))
    : [];
  const remaining = new Map(answers);
  for (const step of params.steps ?? []) {
    const groups: FormPdfSection["groups"] = [];
    let group: FormPdfSection["groups"][number] = { rows: [] };
    for (const field of step.fields) {
      if (field.type === "section-header") {
        if (group.rows.length) groups.push(group);
        group = { title: field.label, rows: [] };
      } else if (remaining.has(field.name)) {
        group.rows.push(...rowsFor(field.label, remaining.get(field.name)));
        remaining.delete(field.name);
      }
    }
    if (group.rows.length) groups.push(group);
    if (groups.length) sections.push({ title: step.title, groups });
  }
  if (remaining.size) {
    sections.push({
      title: "Additional submitted information",
      groups: [{ rows: Array.from(remaining, ([key, value]) => rowsFor(labelFor(key), value)).flat() }],
    });
  }

  return createFormPdf(params.submittedByAgent ? "Agent-submitted client application" : "Client application", sections);
}
