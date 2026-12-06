// Opinion Wall — fill missing leader portraits from Wikipedia/Wikidata.
// For every leader in src/data/leaders.ts without a photoFile, resolve the
// English Wikipedia article by name, take its freely-licensed lead image
// (pilicense=free), verify the Commons license via imageinfo extmetadata
// (preferred: Public domain / CC0 / CC BY; fallback: CC BY-SA — all are
// free Commons licenses, recorded per leader), verify the 250px thumb
// returns 200, and write the Commons filename back into leaders.ts.
// Existing photoFile values are kept (verified, not re-fetched).
// Run: node scripts/fetch-photos.mjs  (results cached in photos-cache.json)
// Then: npm run build, and Li re-runs `node supabase/seed-leaders.mjs`
// to push photo_url into Supabase.

import { readFileSync, writeFileSync, existsSync } from "node:fs";

const UA = { "User-Agent": "OpinionWall/1.0 (opinionwall.net; portrait fetch)" };
const CACHE_PATH = new URL("./photos-cache.json", import.meta.url);
const LEADERS_PATH = new URL("../src/data/leaders.ts", import.meta.url);

const ROW_RE =
  /^\s*\["([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", (\d+), (\d+)(?:, "((?:[^"\\]|\\.)*)")?\]/gm;

const BAD_FILE = /(flag|map|signature|logo|coat|arms|seal|emblem|blank|icon|symbol|bandera|election|ballot)/i;
// Portraits are photos, never vector diagrams or documents.
const BAD_EXT = /\.(svg|pdf|gif)$/i;

// Compact name form for title matching: "J. B. Pritzker" == "JB Pritzker",
// "António Guterres" == "Antonio Guterres", "Lee Jae-myung" == "Lee Jae Myung".
function compact(s) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
}

// The Wikipedia article title must be the leader (exact match, or the
// leader's name plus a parenthetical disambiguator). Without this the
// search happily returns a father, spouse, rival, building, flag or
// election map — 41 wrong photos in the first run (Betty Ford for
// Elizabeth Warren, Mahmood Mamdani for Zohran Mamdani, Li Keqiang for
// Li Qiang, Angela Merkel for Christine Lagarde…).
function titleMatches(title, nameEn) {
  const t = compact(title);
  const n = compact(nameEn);
  if (t === n) return true;
  // "Willem-Alexander of the Netherlands", "Philippe of Belgium",
  // "Haakon, Crown Prince of Norway", "Frederik X (…)" — the article
  // title starts with the leader's name plus a royal/comma suffix.
  if (t.startsWith(n)) {
    const rest = title.slice(nameEn.length).trim();
    if (rest.startsWith("(") || rest.startsWith(" of ") || rest.startsWith(",")) return true;
  }
  // Small transliteration wobble, e.g. Nikolai vs Nikolay Denkov.
  // Lengths must be EQUAL: a shorter name plus extra characters (e.g.
  // "Haakon IV" for "Haakon") is a different person, not a wobble.
  if (t.length === n.length) {
    let d = 0;
    for (let i = 0; i < t.length; i++) if (t[i] !== n[i]) d++;
    if (d <= 2) return true;
  }
  return false;
}

// Leaders whose Wikipedia article lives under a different name than the
// roster's nameEn (common name / regnal name). The alias is tried as an
// exact title before the roster name.
const TITLE_ALIASES = {
  "Ferdinand Marcos Jr.": "Bongbong Marcos",
  "Salman bin Abdulaziz": "Salman of Saudi Arabia",
  // Single-name monarchs: a bare-name search never surfaces their article.
  Philippe: "Philippe of Belgium",
  "Willem-Alexander": "Willem-Alexander of the Netherlands",
  Haakon: "Haakon, Crown Prince of Norway",
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function getJson(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: UA });
      if (res.status === 429 || res.status >= 500) {
        await sleep(1000 * (i + 1));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      await sleep(1000 * (i + 1));
    }
  }
  return null;
}

async function headOk(url) {
  try {
    const res = await fetch(url, { method: "HEAD", headers: UA, redirect: "follow" });
    return res.ok;
  } catch {
    return false;
  }
}

// 1. Wikipedia search -> freely licensed lead image filename.
// Exact-title lookup FIRST (most precise), then search — but only a page
// whose title matches the leader is ever accepted.
async function findPortrait(nameEn) {
  const names = TITLE_ALIASES[nameEn] ? [TITLE_ALIASES[nameEn], nameEn] : [nameEn];
  const base = "https://en.wikipedia.org/w/api.php";
  for (const name of names) {
    const q = encodeURIComponent(name);
    const urls = [
      `${base}?action=query&titles=${q}&prop=pageimages&piprop=thumbnail|name&pithumbsize=250&pilicense=free&format=json&formatversion=2`,
      `${base}?action=query&generator=search&gsrsearch=${q}&gsrnamespace=0&gsrlimit=5&prop=pageimages&piprop=thumbnail|name&pithumbsize=250&pilicense=free&format=json&formatversion=2`,
      // Last resort: the API's free-license flag misses some free images
      // (e.g. "Attribution"-licensed royal portraits). The Commons
      // license check below still gates everything, so nothing non-free
      // can slip through.
      `${base}?action=query&titles=${q}&prop=pageimages&piprop=thumbnail|name&pithumbsize=250&format=json&formatversion=2`,
    ];
    for (const url of urls) {
      const data = await getJson(url);
      const pages = data?.query?.pages;
      if (!pages) continue;
      for (const p of pages) {
        const file = p.pageimage;
        if (!file || BAD_FILE.test(file) || BAD_EXT.test(file)) continue;
        if (!titleMatches(p.title, name)) continue;
        return { file, title: p.title };
      }
    }
  }
  return null;
}

// 2. Commons license check.
async function licenseOf(file) {
  const url =
    "https://commons.wikimedia.org/w/api.php?action=query&titles=File:" +
    encodeURIComponent(file) +
    "&prop=imageinfo&iiprop=extmetadata&format=json&formatversion=2";
  const data = await getJson(url);
  const page = data?.query?.pages?.[0];
  const meta = page?.imageinfo?.[0]?.extmetadata;
  return meta?.LicenseShortName?.value || "";
}

function licenseTier(license) {
  if (/public domain/i.test(license)) return "preferred";
  if (/CC0/i.test(license)) return "preferred";
  if (/^CC BY( |-|$)/i.test(license) && !/BY-SA/i.test(license)) return "preferred";
  // Commons short names / government open licences that are free and
  // attribution-only: "Attribution" is CC BY under another template name,
  // GODL-India and OGL are the Indian / UK open-government licences.
  if (/^Attribution$/i.test(license.trim())) return "preferred";
  if (/GODL/i.test(license)) return "preferred";
  if (/^OGL/i.test(license.trim())) return "preferred";
  // "European Parliament" is the EP's attribution-only licence (© European
  // Union, europarl legal notice) — free with attribution, used as the
  // Wikipedia lead image (e.g. King Philippe's official portrait).
  if (/European Parliament/i.test(license)) return "preferred";
  if (/CC BY-SA/i.test(license)) return "bysa-fallback";
  return "other";
}

const src = readFileSync(LEADERS_PATH, "utf8");
const rows = [...src.matchAll(ROW_RE)].map((m) => ({
  slug: m[1], nameEn: m[2], nameZh: m[3], cc: m[4], countryEn: m[5],
  countryZh: m[6], continent: m[7], roleEn: m[8], roleZh: m[9],
  pros: m[10], cons: m[11], photoFile: m[12] || "",
}));
console.log(`parsed ${rows.length} leaders`);

// Board order (Muse v74 first-40) for the top-40 floor — see MUSE_ORDER
// in src/data/leaders.ts. Rows are checked in file order otherwise.
const MUSE_ORDER = [
  "donald-trump", "jd-vance", "elizabeth-warren", "ron-desantis", "gavin-newsom", "zohran-mamdani",
  "xi-jinping", "li-qiang", "hibatullah-akhundzada", "sergio-mattarella",
  "frederik-x", "hakainde-hichilema", "netumbo-nandi-ndaitwah", "willem-alexander", "haakon-norway",
  "philippe-belgium", "droupadi-murmu", "antonio-jose-seguro", "konstantinos-tasoulas", "gordana-siljanovska-davkova",
  "alexander-van-der-bellen", "frank-walter-steinmeier", "prabowo-subianto", "iliana-iotova", "keiko-fujimori",
  "serdar-berdimuhamedow", "italo-righi", "vahagn-khachaturyan", "andras-baka", "bola-tinubu",
  "jose-maria-neves", "isaac-herzog", "ferdinand-marcos-jr", "albulena-haxhiu", "mahmoud-abbas",
  "lee-jae-myung", "zoran-milanovic", "luis-abinader", "king-salman", "recep-tayyip-erdogan",
];
const TOP40 = new Set(MUSE_ORDER);

const cache = existsSync(CACHE_PATH) ? JSON.parse(readFileSync(CACHE_PATH, "utf8")) : {};
const results = {};
let done = 0;

async function processOne(row) {
  const cached = cache[row.slug];
  if (cached?.file) {
    results[row.slug] = cached;
    return;
  }
  // Never fetch: the only Commons portrait for each has "Taiwan" in its
  // filename, which the no-Taiwan rule forbids in source. Initial card.
  if (row.slug === "terrance-drew" || row.slug === "feleti-teo") {
    results[row.slug] = { file: "", license: "", tier: "manual-drop", note: "only Commons portrait filename contains Taiwan — dropped per no-Taiwan rule" };
    return;
  }
  let found = await findPortrait(row.nameEn);
  if (!found) {
    // Transient API failures (429/5xx under concurrency) look exactly
    // like "no image" — retry once after a pause before giving up.
    await sleep(2000);
    found = await findPortrait(row.nameEn);
  }
  if (!found) {
    results[row.slug] = { file: "", license: "", tier: "missing", note: "no free lead image" };
    return;
  }
  const license = await licenseOf(found.file);
  const tier = licenseTier(license);
  if (tier === "other") {
    results[row.slug] = { file: "", license, tier: "rejected", note: `license not free enough: ${license} (candidate ${found.file})` };
    return;
  }
  const ok = await headOk(
    `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(found.file)}?width=250`,
  );
  if (!ok) {
    results[row.slug] = { file: "", license, tier: "rejected", note: `thumb not 200 for ${found.file}` };
    return;
  }
  results[row.slug] = { file: found.file, license, tier, article: found.title };
}

// Keep existing photos (verify thumb only).
for (const row of rows.filter((r) => r.photoFile)) {
  const ok = await headOk(
    `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(row.photoFile)}?width=250`,
  );
  const license = ok ? await licenseOf(row.photoFile) : "";
  results[row.slug] = { file: row.photoFile, license, tier: licenseTier(license) || "kept", kept: true, thumbOk: ok };
  console.log(`kept ${row.slug}: ${row.photoFile} (thumb ${ok ? "200" : "FAIL"}, license: ${license})`);
}

const todo = rows.filter((r) => !r.photoFile);
// Simple worker pool.
const CONC = 4;
let idx = 0;
async function worker() {
  while (idx < todo.length) {
    const row = todo[idx++];
    await processOne(row);
    done++;
    if (done % 25 === 0) console.log(`... ${done}/${todo.length} fetched`);
    await sleep(120);
  }
}
await Promise.all(Array.from({ length: CONC }, worker));

// Merge cache + write back.
Object.assign(cache, results);
writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2));

// Update leaders.ts lines.
let text = src;
let updated = 0;
const esc = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
for (const row of rows) {
  const res = results[row.slug];
  if (!res?.file || row.photoFile === res.file) continue;
  const lineRe = new RegExp(`^  \\["${row.slug}",.*\\],?$`, "m");
  const rebuilt =
    `  ["${esc(row.slug)}", "${esc(row.nameEn)}", "${esc(row.nameZh)}", "${esc(row.cc)}", ` +
    `"${esc(row.countryEn)}", "${esc(row.countryZh)}", "${esc(row.continent)}", "${esc(row.roleEn)}", ` +
    `"${esc(row.roleZh)}", ${row.pros}, ${row.cons}, "${esc(res.file)}"],`;
  if (!lineRe.test(text)) {
    console.log(`WARN: line not found for ${row.slug}`);
    continue;
  }
  text = text.replace(lineRe, rebuilt);
  updated++;
}
writeFileSync(LEADERS_PATH, text);

const filled = rows.filter((r) => results[r.slug]?.file).length;
const missing = rows.filter((r) => !results[r.slug]?.file);
const bysa = rows.filter((r) => results[r.slug]?.tier === "bysa-fallback").length;
const top40missing = [...TOP40].filter((s) => !results[s]?.file);
console.log(`\nDONE: ${filled}/${rows.length} leaders now have photos (updated ${updated} rows in leaders.ts)`);
console.log(`CC BY-SA fallback used for ${bysa} leaders`);
console.log(`Top-40 missing: ${top40missing.length} ${JSON.stringify(top40missing)}`);
console.log(`Missing (${missing.length}): ${missing.slice(0, 40).map((r) => r.slug).join(", ")}${missing.length > 40 ? " ..." : ""}`);
