import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PROFILE_URL = "https://www.instagram.com/ggba_global/";
const LIMIT = 12;
const OUTPUT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../src/lib/instagramEmbeds.json"
);

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "google-chrome",
    "chromium",
    "chromium-browser",
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      execFileSync("which", [candidate], { stdio: "ignore" });
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }

  throw new Error(
    "No Chrome/Chromium binary found. Install Chrome or set CHROME_PATH."
  );
}

function extractLinks(html) {
  const links = html.matchAll(/\/(p|reel|tv)\/([A-Za-z0-9_-]+)\/?/g);
  const urls = new Set();

  for (const match of links) {
    urls.add(`https://www.instagram.com/${match[1]}/${match[2]}/`);
  }

  return [...urls].slice(0, LIMIT);
}

const chrome = findChrome();
const userDataDir = mkdtempSync(join(tmpdir(), "ggba-ig-"));

let html;
try {
  html = execFileSync(
    chrome,
    [
      "--headless",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      `--user-data-dir=${userDataDir}`,
      "--virtual-time-budget=15000",
      "--dump-dom",
      PROFILE_URL,
    ],
    { encoding: "utf8", maxBuffer: 20 * 1024 * 1024, timeout: 90000 }
  );
} finally {
  rmSync(userDataDir, { recursive: true, force: true });
}

const urls = extractLinks(html);
if (urls.length === 0) {
  throw new Error(
    "No post links were found. Instagram may have changed its markup or blocked this request."
  );
}

writeFileSync(OUTPUT, `${JSON.stringify(urls, null, 2)}\n`, "utf8");
console.log(`Updated ${OUTPUT} with ${urls.length} real @ggba_global links.`);
