// Opinion Wall — data sanity checks (run before every deploy).
// node scripts/check-data.mjs
import { readFileSync } from "node:fs";

const src = readFileSync("src/data/leaders.ts", "utf8");
// Same strict row pattern as supabase/seed-leaders.mjs (photo field
// tolerates \" escapes) so the two counts can never diverge again.
const rows = [...src.matchAll(/^\s*\["([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", (\d+), (\d+)(?:, "((?:[^"\\]|\\.)*)")?\]/gm)];
const failures = [];
if (rows.length !== 395) failures.push(`leader rows: expected 395, got ${rows.length}`);
const slugs = new Set(), names = new Set();
for (const [, slug, name] of rows) {
  if (slugs.has(slug)) failures.push(`duplicate slug: ${slug}`);
  if (names.has(name.toLowerCase())) failures.push(`duplicate name: ${name}`);
  slugs.add(slug); names.add(name.toLowerCase());
}
const pinned = ["donald-trump", "jd-vance", "elizabeth-warren", "ron-desantis", "gavin-newsom", "zohran-mamdani"];
for (const s of pinned) if (!slugs.has(s)) failures.push(`missing pinned leader: ${s}`);
const first6 = rows.slice(0, 6).map((r) => r[1]);
if (JSON.stringify(first6) !== JSON.stringify(pinned)) failures.push(`pin order wrong: ${first6.join(",")}`);
const body = src.replace(/^\/\/.*$/gm, "").replace(/Taiwan People's Party/g, "");
const taiwan = body.match(/Taiwan/g);
if (taiwan) failures.push(`forbidden word "Taiwan" appears ${taiwan.length}x — use Republic of China`);
const chinaOnly = [...src.replace(/^\/\/.*$/gm, "").matchAll(/"China"/g)];
if (chinaOnly.length) failures.push(`bare "China" appears ${chinaOnly.length}x — use China PR`);
if (failures.length) { console.error("FAIL\n" + failures.join("\n")); process.exit(1); }
console.log(`OK: ${rows.length} leaders, no duplicate slugs/names, pinned top-6 correct, no Taiwan/bare-China.`);

// --- Banned-word sweep: the production site must not contain any
// placeholder / unconnected language anywhere in source or README.
// localStorage may only appear in src/lib/device.ts (device identity +
// language choice, both documented there).
import { readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
const BANNED = [
  [/\bdemo\b/i, "demo"],
  [/sample post/i, "sample post"],
  [/Sample User/, "Sample User"],
  [/演示/, "演示"],
  [/演示版/, "演示版"],
];
const bannedHits = [];
function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (entry === "node_modules" || entry === ".next" || entry === "out") continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (/\.(ts|tsx|js|mjs|md|json|sql)$/.test(entry) && !/package-lock\.json$/.test(entry) && !p.endsWith("scripts/check-data.mjs")) {
      const text = readFileSync(p, "utf8");
      for (const [re, label] of BANNED) {
        if (re.test(text)) bannedHits.push(`${p}: banned word "${label}"`);
      }
      if (text.includes("localStorage") && !p.endsWith("src/lib/device.ts")) {
        // Only actual storage calls count; a comment merely mentioning
        // localStorage (e.g. pointing at device.ts) is fine.
        if (/localStorage\s*\.\s*(getItem|setItem|removeItem|clear)\b/.test(text)) {
          bannedHits.push(`${p}: localStorage used outside src/lib/device.ts`);
        }
      }
    }
  }
}
walk("src");
walk("supabase");
walk("scripts");
if (existsSync("README.md")) {
  const readme = readFileSync("README.md", "utf8");
  for (const [re, label] of BANNED) {
    if (re.test(readme)) bannedHits.push(`README.md: banned word "${label}"`);
  }
}
if (bannedHits.length) { console.error("FAIL\n" + bannedHits.join("\n")); process.exit(1); }
console.log("OK: no banned placeholder language; localStorage only in src/lib/device.ts.");
