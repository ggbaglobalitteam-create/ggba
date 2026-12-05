import { readFileSync } from "node:fs";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import type { StepConfig } from "@/types/visa";

const font = join(process.cwd(), "src/lib/pdf/assets/DejaVuSans.ttf");
const internalFields = new Set(["__submittedAt", "__furthestStep", "currentStep", "prefilledFields"]);

function labelFor(key: string) {
  return key.replace(/[_-]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());
}

function rowsFor(label: string, value: unknown): [string, string][] {
  if (Array.isArray(value)) {
    return value.length ? value.flatMap((entry, index) => rowsFor(`${label} ${index + 1}`, entry)) : [[label, "None"]];
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([key]) => !internalFields.has(key));
    return entries.length ? entries.flatMap(([key, entry]) => rowsFor(`${label} / ${labelFor(key)}`, entry)) : [[label, "—"]];
  }
  const display = value === true ? "Yes" : value === false ? "No" : String(value ?? "").trim() || "—";
  return [[label, display]];
}

export async function createApplicationPdf(params: {
  applicationId: string;
  purpose: string;
  destinationCountry: string;
  submittedAtIso: string;
  formData: unknown;
  steps?: StepConfig[];
  agency?: string | null;
  submittedByAgent?: boolean;
}): Promise<Buffer> {
  const pdf = new PDFDocument({ size: "A4", margin: 42, info: { Title: "GGBA Global application" } });
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });
  pdf.font(readFileSync(font));
  const left = pdf.page.margins.left;
  const width = pdf.page.width - left - pdf.page.margins.right;
  const bottom = () => pdf.page.height - pdf.page.margins.bottom;
  const section = (title: string) => {
    if (pdf.y + 55 > bottom()) pdf.addPage();
    const top = pdf.y;
    pdf.rect(left, top, width, 24).fill("#142235");
    pdf.fillColor("#ffffff").fontSize(10).text(title, left + 8, top + 6, { width: width - 16, lineBreak: false });
    pdf.x = left;
    pdf.y = top + 31;
  };
  const row = ([name, value]: [string, string]) => {
    pdf.fontSize(9);
    const column = Math.round(width * 0.34);
    const labelHeight = pdf.heightOfString(name, { width: column - 10 });
    const valueHeight = pdf.heightOfString(value, { width: width - column - 8 });
    const height = Math.max(labelHeight, valueHeight) + 7;
    if (pdf.y + Math.min(height, 160) > bottom()) pdf.addPage();
    const top = pdf.y;
    const startPage = pdf.page;
    pdf.fillColor("#334155").text(name, left, top, { width: column - 10 });
    pdf.fillColor("#111827").text(value, left + column, top, { width: width - column - 8 });
    if (pdf.page === startPage) pdf.y = top + height;
    else pdf.moveDown(0.55);
    pdf.x = left;
  };

  pdf.fillColor("#142235").fontSize(20).text("GGBA Global");
  pdf.fontSize(12).text(params.submittedByAgent ? "Agent-submitted client application" : "Client application");
  pdf.moveDown();
  section("Application details");
  [
    ["Application reference", params.applicationId],
    ["Destination", params.destinationCountry],
    ["Purpose", params.purpose],
    ["Submitted", params.submittedAtIso],
    ...(params.agency ? [["Registered agency", params.agency]] : []),
  ].forEach(([name, value]) => row([name, value]));

  const answers = params.formData && typeof params.formData === "object" && !Array.isArray(params.formData)
    ? Object.entries(params.formData).filter(([key]) => !internalFields.has(key))
    : [];
  const remaining = new Map(answers);
  for (const step of params.steps ?? []) {
    const fields = step.fields.filter((field) => remaining.has(field.name));
    if (!fields.length) continue;
    section(step.title);
    for (const field of fields) {
      rowsFor(field.label, remaining.get(field.name)).forEach(row);
      remaining.delete(field.name);
    }
  }
  if (remaining.size) {
    section(params.steps?.length ? "Additional submitted information" : "Submitted information");
    for (const [key, value] of remaining) rowsFor(labelFor(key), value).forEach(row);
  }
  pdf.end();
  return result;
}
