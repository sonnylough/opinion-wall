// Opinion Wall — weekly PK Events (Li, 2026-12-10).
//
// One PK per week. A PK pairs two leaders head-to-head and users vote
// for one side (one vote per device per event) and comment on the
// matchup. The event metadata lives in this static file — no DB
// migration is needed to schedule an event; the votes and comments
// live in Supabase (pk_votes / pk_comments, migration 0024).
//
// PAIRING RULE (Li, 2026-12-10): each weekly PK pairs the TWO HOTTEST
// leaders on the platform — hottest-vs-hottest, usually across party
// lines (classic example: the hottest Democrat vs the hottest
// Republican). NOT only ouster-vs-successor pairs; the Netanyahu vs
// Eisenkot leadership-change PK below is the pilot/first event only.
//
// "Hottest", defined data-driven:
//   Heat = published reasons (all-time) + endorsement vote units
//   (all-time) — exactly the Heat number the homepage sort uses.
//   Weekly heat = the same count restricted to the last 7 days
//   (reasons.created_at + endorsements.created_at).
//   Run `node scripts/pk-hottest.mjs` (needs NEXT_PUBLIC_SUPABASE_URL
//   + NEXT_PUBLIC_SUPABASE_ANON_KEY in the environment) to print the
//   current top-10 hottest leaders, all-time and last-7-days, and pick
//   the week's pair from it. Party is NOT a data field on the site,
//   so "hottest Democrat vs hottest Republican" is a human pick from
//   that hottest list, not an automated query.
//
// TO SCHEDULE A NEW WEEK: add one entry to PK_EVENTS below (slug,
// titles, news context, the two leader slugs, start/end dates), push,
// and add the /pk/<slug>/ URL to STATIC_PATHS in
// functions/sitemap.xml.js. One PK per week — the live event is the
// one whose date range contains today; the homepage shows it (or the
// next upcoming one when none is live).

export type PkEventStatus = "upcoming" | "live" | "ended";

export type PkEvent = {
  /** URL slug: /pk/<slug>/ — unique, kebab-case, never reused. */
  slug: string;
  /** English title, shown in the UI (other languages fall back to it). */
  titleEn: string;
  /** Chinese title (shown on zh-CN / zh-TW UI). */
  titleZh: string;
  /** News context, English — what happened, in one or two sentences. */
  newsEn: string;
  /** News context, Chinese. */
  newsZh: string;
  /** Leader A slug (left side of the VS panel). */
  leaderA: string;
  /** Leader B slug (right side of the VS panel). */
  leaderB: string;
  /** First day votes are open (YYYY-MM-DD, UTC). */
  startAt: string;
  /** Last day votes are open (YYYY-MM-DD, UTC, inclusive). */
  endAt: string;
};

export const PK_EVENTS: PkEvent[] = [
  {
    slug: "israel-leadership-change-2026",
    titleEn: "Israel Leadership Change",
    titleZh: "以色列换帅",
    newsEn:
      "On December 10, 2026, the Knesset voted 58–50 to swear in Gadi Eisenkot as Israel's 15th prime minister, ousting Benjamin Netanyahu after 19 years in power. Netanyahu now leads the opposition — and says he will return.",
    newsZh:
      "2026年12月10日，以色列议会以58比50通过信任投票，加迪·艾森科特宣誓成为以色列第15任总理，执政19年的本雅明·内塔尼亚胡下台，转任反对党领袖，并称还会回来。",
    leaderA: "benjamin-netanyahu",
    leaderB: "gadi-eisenkot",
    startAt: "2026-12-10",
    endAt: "2026-12-17",
  },
];

/** Status of one event on a given date (default: today, UTC). */
export function pkStatus(ev: PkEvent, now: Date = new Date()): PkEventStatus {
  const day = now.toISOString().slice(0, 10);
  if (day < ev.startAt) return "upcoming";
  if (day > ev.endAt) return "ended";
  return "live";
}

export function getPkEvent(slug: string): PkEvent | undefined {
  return PK_EVENTS.find((e) => e.slug === slug);
}

/** The live PK (first one whose range contains today), if any. */
export function livePkEvent(now: Date = new Date()): PkEvent | undefined {
  return PK_EVENTS.find((e) => pkStatus(e, now) === "live");
}

/** Next upcoming PK after today (used when no event is live). */
export function nextPkEvent(now: Date = new Date()): PkEvent | undefined {
  const day = now.toISOString().slice(0, 10);
  return PK_EVENTS.filter((e) => e.startAt > day).sort((a, b) =>
    a.startAt.localeCompare(b.startAt),
  )[0];
}

/** Events sorted newest-first (for the /events list). */
export function pkEventsNewestFirst(): PkEvent[] {
  return [...PK_EVENTS].sort((a, b) => b.startAt.localeCompare(a.startAt));
}

/** Short date range label, e.g. "Dec 10 – Dec 17, 2026". */
export function pkDateRange(ev: PkEvent): string {
  const fmt = (d: string) => {
    const dt = new Date(`${d}T00:00:00Z`);
    return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  };
  const year = ev.startAt.slice(0, 4);
  return `${fmt(ev.startAt)} – ${fmt(ev.endAt)}, ${year}`;
}
