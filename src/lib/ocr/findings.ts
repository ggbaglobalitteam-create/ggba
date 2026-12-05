type OcrLine = { text: string; confidence?: number };

function validatedDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

function mrzExpiry(lines: OcrLine[], now: Date) {
  const row = lines.map((line) => line.text.replace(/\s/g, ""))
    .find((text) => /^[A-Z0-9<]{44}$/.test(text) && /^\d{6}\d$/.test(text.slice(21, 28)) && /^[MF<]$/.test(text[20]));
  if (!row) return null;
  const value = row.slice(21, 27);
  const checksum = [...value].reduce((sum, digit, index) => sum + Number(digit) * [7, 3, 1][index % 3], 0) % 10;
  if (checksum !== Number(row[27])) return null;
  const year = Number(value.slice(0, 2));
  const century = Math.floor(now.getUTCFullYear() / 100) * 100;
  const fullYear = [century - 100 + year, century + year, century + 100 + year]
    .find((candidate) => Math.abs(candidate - now.getUTCFullYear()) <= 25);
  return fullYear ? validatedDate(fullYear, Number(value.slice(2, 4)), Number(value.slice(4, 6))) : null;
}

export function assessIdentityText(lines: OcrLine[], now = new Date()) {
  const confidenceValues = lines.flatMap((line) => typeof line.confidence === "number" ? [line.confidence] : []);
  const confidence = confidenceValues.length
    ? Math.round(confidenceValues.reduce((sum, value) => sum + value, 0) / confidenceValues.length)
    : null;
  const text = lines.map((line) => line.text).join("\n");
  const label = text.match(/(?:expir[ey]|expiration|valid until)(?:\s+date)?[\s:]*([12]\d{3})[-/.](\d{2})[-/.](\d{2})/i);
  const expiresOn = label ? validatedDate(Number(label[1]), Number(label[2]), Number(label[3])) : mrzExpiry(lines, now);
  const readability = confidence !== null && confidence >= 85 && lines.length >= 3 ? "TEXT_READABLE" : "REVIEW_IMAGE";
  return { expiresOn, confidence, readability, reason: expiresOn ? null : "Expiry was not confidently identified." };
}
