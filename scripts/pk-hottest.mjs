// Opinion Wall — hottest leaders for the weekly PK pairing (Li, 2026-12-10).
//
// The weekly PK pairs the TWO HOTTEST leaders on the platform
// (hottest-vs-hottest, usually across party lines — e.g. the hottest
// Democrat vs the hottest Republican). This script prints the current
// top 10 hottest leaders so the week's pair can be picked from real
// data instead of a guess.
//
// "Hottest", defined data-driven (see src/data/pk-events.ts):
//   Heat = published reasons (all-time) + endorsement vote units
//   (all-time) — exactly the Heat number the homepage sort uses.
//   Weekly heat = the same count restricted to the last 7 days.
// A reason counts as 1 vote unit; an endorsement counts as 1 vote
// unit (a like on a positive post or a dislike on a negative post is
// a positive unit; the reverse is a negative unit — same definition
// as the homepage board counts).
//
// Party is NOT a data field on the site, so "hottest Democrat vs
// hottest Republican" is a human pick from this list, not an
// automated query. Pick the pair, add one entry to PK_EVENTS in
// src/data/pk-events.ts, and add the /pk/<slug>/ URL to STATIC_PATHS
// in functions/sitemap.xml.js.
//
// Usage (read-only — the anon key only, never the service key):
//   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co \
//   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key> \
//   node scripts/pk-hottest.mjs
// Or copy the two values into .env.local (gitignored) and run:
//   node scripts/pk-hottest.mjs
// Keys are never printed and never written to a file.

import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) {
    for (const line of readFileSync(".env.local", "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^[\"']|[\"']$/g, "");
    }
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
if (!url || !anonKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY (env or .env.local).");
  process.exit(1);
}

const supabase = createClient(url, anonKey);
const WEEK_AGO = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

const { data: leaderRows, error: leadersError } = await supabase
  .from("leaders")
  .select("id, slug, name_en, role_en")
  .limit(5000);
if (leadersError) {
  console.error("leaders fetch failed:", leadersError.message);
  process.exit(1);
}
const byId = new Map((leaderRows || []).map((r) => [r.id, r]));

// Paginate the reasons table (10k-row page cap) so a big board is not
// silently truncated.
async function fetchAll(table, cols) {
  const out = [];
  let from = 0;
  const PAGE = 1000;
  for (;;) {
    const { data, error } = await supabase.from(table).select(cols).range(from, from + PAGE - 1);
    if (error) throw new Error(`${table} fetch failed: ${error.message}`);
    out.push(...(data || []));
    if (!data || data.length < PAGE) break;
    from += PAGE;
  }
  return out;
}

const reasons = await fetchAll("reasons", "id, leader_id, stance, created_at, status");
const ends = await fetchAll("endorsements", "reason_id, dir, created_at");

const heat = new Map(); // slug -> { all: number, week: number, pos: number, neg: number }
const bump = (slug, pos, neg, isWeek) => {
  const c = heat.get(slug) || { all: 0, week: 0, pos: 0, neg: 0 };
  c.all += pos + neg;
  if (isWeek) c.week += pos + neg;
  c.pos += pos;
  c.neg += neg;
  heat.set(slug, c);
};

const reasonById = new Map();
for (const r of reasons) {
  if (r.status !== "published") continue;
  const leader = byId.get(r.leader_id);
  if (!leader) continue;
  reasonById.set(r.id, { slug: leader.slug, stance: r.stance });
  const isWeek = new Date(r.created_at) >= WEEK_AGO;
  if (r.stance === "positive") bump(leader.slug, 1, 0, isWeek);
  else bump(leader.slug, 0, 1, isWeek);
}
for (const e of ends) {
  const m = reasonById.get(e.reason_id);
  if (!m) continue;
  const isWeek = new Date(e.created_at) >= WEEK_AGO;
  if (m.stance === "positive") {
    if (e.dir === 1) bump(m.slug, 1, 0, isWeek);
    else bump(m.slug, 0, 1, isWeek);
  } else {
    if (e.dir === 1) bump(m.slug, 0, 1, isWeek);
    else bump(m.slug, 1, 0, isWeek);
  }
}

const leaderBySlug = new Map((leaderRows || []).map((l) => [l.slug, l]));
const rows = [...heat.entries()].map(([slug, c]) => {
  const leader = leaderBySlug.get(slug);
  return {
    slug,
    name: leader?.name_en || slug,
    role: leader?.role_en || "",
    all: c.all,
    week: c.week,
    pos: c.pos,
    neg: c.neg,
  };
});

const top = (key, n = 10) => [...rows].sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name)).slice(0, n);

function print(title, list, key) {
  console.log(`\n${title}`);
  if (!list.length) { console.log("  (no votes yet)"); return; }
  list.forEach((r, i) => {
    console.log(`  ${String(i + 1).padStart(2)}. ${r.name} (${r.slug}) — ${r.role} — ${key === "all" ? "heat" : "week heat"} ${r[key]} (pos ${r.pos} / neg ${r.neg})`);
  });
}

print("Hottest — all time (Heat = published reasons + endorsement vote units)", top("all"));
print("Hottest — last 7 days", top("week"));
console.log("\nPick the week's pair from these lists (hottest-vs-hottest, usually across party lines),");
console.log("add one entry to PK_EVENTS in src/data/pk-events.ts, and add its /pk/<slug>/ URL to");
console.log("STATIC_PATHS in functions/sitemap.xml.js.");
