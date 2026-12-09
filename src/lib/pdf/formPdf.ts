import { readFileSync } from "node:fs";
import { join } from "node:path";
import PDFDocument from "pdfkit";

export type FormPdfRow = [label: string, value: string];
export type FormPdfSection = {
  title: string;
  groups: { title?: string; rows: FormPdfRow[] }[];
};

const fontPath = join(process.cwd(), "src/lib/pdf/assets/DejaVuSans.ttf");
const navy = "#0F1B2D";
const gold = "#C6A96A";
const ink = "#1F2937";
const muted = "#48556A";
const margin = 42;
const lineHeight = 14;
const padding = 8;
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function wrapLines(pdf: PDFKit.PDFDocument, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r\n|\n|\r/)) {
    let line = "";
    for (const word of paragraph.match(/\S+|[\t ]+/gu) ?? []) {
      if (!line && !word.trim()) continue;
      if (pdf.widthOfString(line + word) <= width) {
        line += word;
        continue;
      }
      if (line.trim()) lines.push(line.trimEnd());
      line = "";
      if (!word.trim()) continue;
      if (pdf.widthOfString(word) <= width) {
        line = word;
        continue;
      }

      // Long identifiers and unspaced text still need to fit without clipping.
      for (const { segment } of segmenter.segment(word)) {
        if (line && pdf.widthOfString(line + segment) > width) {
          lines.push(line);
          line = "";
        }
        line += segment;
      }
    }
    if (line.trim() || !paragraph.trim()) lines.push(line.trimEnd());
  }
  return lines.length ? lines : [""];
}

function headingLines(pdf: PDFKit.PDFDocument, heading: string, width: number) {
  const lines = wrapLines(pdf, heading, width - pdf.widthOfString("…"));
  return lines.length <= 3 ? lines : [...lines.slice(0, 2), `${lines[2]}…`];
}

export function displayFormValue(value: unknown): string {
  if (value === true) return "Yes";
  if (value === false) return "No";
  if (value == null || (typeof value === "string" && !value.trim())) return "—";
  return String(value);
}

export function createFormPdf(title: string, sections: FormPdfSection[]): Promise<Buffer> {
  const font = readFileSync(fontPath);
  const pdf = new PDFDocument({ size: "A4", margin, bufferPages: true, info: { Title: title, Author: "GGBA Global" } });
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });

  pdf.font(font);
  const width = pdf.page.width - margin * 2;
  const separator = margin + Math.round(width * 0.36);
  const bottom = pdf.page.height - margin - 22;
  let y = margin;

  function textLines(lines: string[], x: number, top: number, size: number, color: string) {
    pdf.fontSize(size).fillColor(color);
    lines.forEach((line, index) => {
      if (line) pdf.text(line, x, top + index * lineHeight, { lineBreak: false });
    });
  }

  function pageHeader(firstPage: boolean) {
    pdf.rect(margin, margin, 20, 3).fill(gold);
    textLines(["GGBA GLOBAL"], margin + 28, margin - 4, 10, navy);
    const titleSize = firstPage ? 19 : 12;
    pdf.fontSize(titleSize).fillColor(navy).text(title, margin, margin + 18, { lineBreak: false });
    y = margin + (firstPage ? 61 : 45);
  }

  function drawSection(number: number, heading: string, continued = false) {
    const tab = String(number).padStart(2, "0");
    pdf.fontSize(11);
    const lines = headingLines(pdf, continued ? `${heading} · continued` : heading, width - 52);
    const height = lines.length * lineHeight + 12;
    pdf.roundedRect(margin, y, width, height, 4).fill(navy);
    pdf.roundedRect(margin + 6, y + 5, 27, 16, 3).fill(gold);
    textLines([tab], margin + 12, y + 6, 9, navy);
    textLines(lines, margin + 43, y + 5, 11, "#FFFFFF");
    y += height + 4;
    pdf.rect(margin, y, width, 22).fill("#E9EEF4");
    textLines(["Field"], margin + padding, y + 5, 9, muted);
    textLines(["Submitted details"], separator + padding, y + 5, 9, muted);
    y += 22;
  }

  pageHeader(true);
  sections.forEach((section, sectionIndex) => {
    const number = sectionIndex + 1;
    pdf.fontSize(11);
    if (y + headingLines(pdf, section.title, width - 52).length * lineHeight + 128 > bottom) {
      pdf.addPage();
      pageHeader(false);
    }
    pdf.outline.addItem(section.title);
    drawSection(number, section.title);

    section.groups.forEach((group) => {
      pdf.fontSize(10);
      const groupLines = group.title ? headingLines(pdf, group.title, width - padding * 2) : [];
      const groupHeight = groupLines.length ? groupLines.length * lineHeight + 12 : 0;
      function groupHeader() {
        if (!groupHeight) return;
        pdf.rect(margin, y, width, groupHeight).fill("#F0EADC");
        textLines(groupLines, margin + padding, y + 5, 10, navy);
        y += groupHeight;
      }
      function nextPage() {
        pdf.addPage();
        pageHeader(false);
        drawSection(number, section.title, true);
        groupHeader();
      }
      if (y + groupHeight + lineHeight * 4 + padding * 2 > bottom) nextPage();
      else groupHeader();

      group.rows.forEach(([label, value], rowIndex) => {
        pdf.fontSize(9.5);
        const left = wrapLines(pdf, label, separator - margin - padding * 2);
        const right = wrapLines(pdf, value, margin + width - separator - padding * 2);
        const total = Math.max(left.length, right.length);
        const fullHeight = total * lineHeight + padding * 2;
        if (y + fullHeight > bottom && total <= 4) nextPage();

        for (let offset = 0; offset < total;) {
          const fit = Math.floor((bottom - y - padding * 2) / lineHeight);
          if (fit < 1) {
            nextPage();
            continue;
          }
          const count = Math.min(fit, total - offset);
          const height = count * lineHeight + padding * 2;
          pdf.rect(margin, y, width, height).fill(rowIndex % 2 === 0 ? "#FFFFFF" : "#F7F9FC");
          pdf.moveTo(separator, y).lineTo(separator, y + height).strokeColor("#E2E8F0").lineWidth(0.5).stroke();
          pdf.moveTo(margin, y + height).lineTo(margin + width, y + height).stroke();
          const labelLines = left.slice(offset, offset + count);
          if (offset > 0 && !labelLines.length) labelLines.push("Continued from previous page");
          textLines(labelLines, margin + padding, y + padding, 9.5, muted);
          textLines(right.slice(offset, offset + count), separator + padding, y + padding, 9.5, ink);
          y += height;
          offset += count;
        }
      });
    });
    y += 14;
  });

  const pages = pdf.bufferedPageRange();
  for (let index = 0; index < pages.count; index++) {
    pdf.switchToPage(pages.start + index);
    const footerY = pdf.page.height - margin - 6;
    pdf.moveTo(margin, footerY - 8).lineTo(margin + width, footerY - 8).strokeColor("#E2E8F0").lineWidth(0.5).stroke();
    textLines(["Private application record"], margin, footerY, 8, muted);
    const page = `${index + 1} / ${pages.count}`;
    pdf.fontSize(8);
    textLines([page], margin + width - pdf.widthOfString(page), footerY, 8, muted);
  }
  pdf.end();
  return result;
}
