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
if (rows.length !== 395) {
  console.error(`Expected 395 leader rows in src/data/leaders.ts, got ${rows.length}. Aborting.`);
  process.exit(1);
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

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
  photo_url: r[12] ? r[12].replace(/\\(.)/g, "$1") : null,
  photo_license: r[12] ? "CC BY-SA" : null,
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
