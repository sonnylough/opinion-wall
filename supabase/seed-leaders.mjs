// Opinion Wall — seed the leaders table from src/data/leaders.ts.
// Upserts by slug (roster fields only). The homepage ranking counts and
// the PROS/CONS bar keep using the static seed numbers in leaders.ts;
// live posts, votes and tags are read from Supabase at runtime.
//
// Usage (needs a real Supabase project — keys are never in this file):
//   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co \
//   SUPABASE_SERVICE_ROLE_KEY=<service_role key> \
//   node supabase/seed-leaders.mjs
// Or copy the two values into .env.local (gitignored) and run:
//   node supabase/seed-leaders.mjs
// The service role key bypasses RLS — run this only from your own
// machine, never from the browser and never in CI logs.

import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) {
    for (const line of readFileSync(".env.local", "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
if (!url || !serviceKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.\n" +
      "Create a Supabase project, run supabase/schema.sql, then set the\n" +
      "two values in .env.local (see .env.example) and re-run.",
  );
  process.exit(1);
}

const src = readFileSync("src/data/leaders.ts", "utf8");
const rows = [
  ...src.matchAll(
    /^\s*\["([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)", (\d+), (\d+)(?:, "((?:[^"\\]|\\.)*)")?\]/gm,
  ),
];
if (rows.length !== 544) {
  console.error(`Expected 544 leader rows in src/data/leaders.ts, got ${rows.length}. Aborting.`);
  process.exit(1);
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

// Preserve DB-managed portraits (Li, 2026-12-07): leaders whose portrait
// came from an approved suggestion (e.g. Metsola, Nawrocki) have NO photo
// in leaders.ts, so the old seed overwrote their photo_url with null on
// every run — the 2026-12-07 04:00 run wiped both approved portraits.
// Keep the existing DB photo unless the static row carries one.
const { data: existingPhotos } = await supabase
  .from("leaders")
  .select("slug, photo_url, photo_license, photo_contributor");
const keptPhotos = new Map((existingPhotos ?? []).map((r) => [r.slug, r]));

const payload = rows.map((r) => ({
  slug: r[1],
  name_en: r[2],
  name_zh: r[3],
  country_code: r[4],
  country_en: r[5],
  country_zh: r[6],
  continent: r[7],
  role_en: r[8],
  role_zh: r[9],
  // The photo field is captured raw from the TS source, so unescape it
  // (\" → ") before storing — e.g. Philip_"Brave"_Davis_(profile).jpg.
  // No static photo: keep whatever the DB already has (approved portrait).
  photo_url: r[12] ? r[12].replace(/\\(.)/g, "$1") : (keptPhotos.get(r[1])?.photo_url ?? null),
  photo_license: r[12] ? "CC BY-SA" : (keptPhotos.get(r[1])?.photo_license ?? null),
  photo_contributor: keptPhotos.get(r[1])?.photo_contributor ?? null,
  org: r[7] === "Global" || r[7] === "Regional",
}));

// Dedupe by slug (leaders.ts itself dedupes, but stay safe).
const seen = new Set();
const unique = payload.filter((p) => (seen.has(p.slug) ? false : (seen.add(p.slug), true)));

const { error, count } = await supabase
  .from("leaders")
  .upsert(unique, { onConflict: "slug", count: "exact" });

if (error) {
  console.error("Seed failed:", error.message);
  process.exit(1);
}
console.log(`OK: upserted ${unique.length} leaders by slug (${count ?? "?"} rows reported).`);

// DELETE leaders no longer in the roster (upsert never removes rows).
// E.g. 2026-12-06: the 73 "Former ..." office holders were dropped from
// leaders.ts (Li: only current office holders are listed). Their posts,
// votes, tags and rebuttals go with them — the FKs in schema.sql are
// ON DELETE CASCADE, so deleting the leader row cascades. Run this seed
// again after any future roster removal and the stale rows are pruned.
//
// NEVER delete admin-added leaders (Li, 2026-12-07): leaders added
// from the site (/admin add, approve-and-add, auto-review) live ONLY
// in the DB — they have no row in leaders.ts, so the stale-cleanup
// below would delete them on the next seed run. admin_added = true
// rows are always excluded from the stale set.
const rosterSlugs = new Set(unique.map((p) => p.slug));
const { data: existing, error: listError } = await supabase.from("leaders").select("slug, admin_added, photo_url");
if (listError) {
  console.error("Seed cleanup failed (could not list leaders):", listError.message);
  process.exit(1);
}
// SAFETY (Li, 2026-12-08): the 2026-12-08 run deleted Yao Huaming, a
// site-added leader whose admin_added flag was not set (his row came
// back through a path that did not set it). Never delete a leader that
// holds an approved portrait (photo_url) — that is independent proof
// the row is site-managed — even if admin_added is false. Only a
// leader with no portrait AND no admin_added flag AND not in the
// roster is treated as stale.
const stale = (existing ?? [])
  .filter((r) => !r.admin_added && !r.photo_url)
  .map((r) => r.slug)
  .filter((s) => !rosterSlugs.has(s));
const protectedSite = (existing ?? [])
  .filter((r) => !rosterSlugs.has(r.slug) && (r.admin_added || r.photo_url))
  .map((r) => r.slug);
if (protectedSite.length) {
  console.log(`OK: kept ${protectedSite.length} site-managed leader(s) not in the static roster: ${protectedSite.join(", ")}.`);
}
if (stale.length) {
  const { error: delError } = await supabase.from("leaders").delete().in("slug", stale);
  if (delError) {
    console.error("Seed cleanup failed (could not delete stale leaders):", delError.message);
    process.exit(1);
  }
  console.log(`OK: deleted ${stale.length} stale leader(s) no longer in the roster: ${stale.join(", ")}.`);
} else {
  console.log("OK: no stale leaders to delete.");
}
