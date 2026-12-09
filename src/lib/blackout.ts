// Opinion Wall — Taiwan election blackout (Li, 2026-12-09).
//
// Under Article 53(2) of the Republic of China Election and Recall Act
// (公職人員選舉罷免法第53條第2項), no one may publish, report,
// disseminate, comment on or quote poll data in the 10 days before
// voting, through the end of voting. The Central Election Commission
// treats AGGREGATED public opinions as poll data ("將民眾有關候選人或
// 選舉所為之意見表達，予以彙計公開" — CEC 103.12.01 letter), so the
// site's aggregated ratings (positive share, scores, grades, rankings)
// count. Violating Article 53 carries a fine of NT$500,000–5,000,000
// (Article 110(5)). The ban covers old and new poll data alike, so
// during a blackout the site must HIDE the existing aggregated numbers,
// not just stop collecting new votes.
//
// This module is the technical switch. It is date-driven and automatic:
// when today (Taipei date) falls inside a blackout window for a Taiwan
// election, `isTaiwanBlackout()` returns true and the UI hides the
// aggregated numbers for Republic of China (Taiwan) leaders only.
// Individual user posts stay visible — they are personal opinions, not
// aggregated poll data.
//
// The site's ratings are user ratings / a leaderboard (用戶評分/排行榜),
// NEVER a poll (民調). No "民調" / "poll" wording is used anywhere for
// the rankings (verified 2026-12-09: zero matches in src/).

// A Taiwan election. voteDate is the voting day (YYYY-MM-DD, Taipei).
// Blackout = [voteDate - 10 days, voteDate] inclusive, i.e. "投票日前
// 十日起至投票時間截止前".
export interface TaiwanElection {
  id: string;
  // Short label, e.g. "2028 presidential + legislative".
  label: string;
  voteDate: string; // YYYY-MM-DD
  // True once the Central Election Commission has announced this date.
  confirmed: boolean;
}

// TENTATIVE (Li, 2026-12-09): the CEC has NOT announced the official
// date for the Jan 2028 election as of Dec 2026. 2028-01-15 is the
// expected voting day (a Saturday in mid-January, the usual pattern;
// 2024 was Jan 13, 2020 Jan 11, 2016 Jan 16). UPDATE voteDate the day
// the CEC announces the official date — the blackout window follows it
// automatically. Add future elections (local, by-election, recall) here.
export const TAIWAN_ELECTIONS: TaiwanElection[] = [
  {
    id: "tw-2028-general",
    label: "2028 presidential + legislative",
    voteDate: "2028-01-15",
    confirmed: false,
  },
];

// Blackout window for one election, as [start, end] Taipei dates
// (inclusive). Start = voteDate minus 10 days.
export function blackoutWindow(e: TaiwanElection): { start: string; end: string } {
  const vote = new Date(`${e.voteDate}T12:00:00+08:00`);
  const start = new Date(vote.getTime() - 10 * 24 * 60 * 60 * 1000);
  const y = start.getFullYear();
  const m = String(start.getMonth() + 1).padStart(2, "0");
  const d = String(start.getDate()).padStart(2, "0");
  return { start: `${y}-${m}-${d}`, end: e.voteDate };
}

// Current date in Taipei as YYYY-MM-DD (lexicographically comparable).
export function taipeiDateString(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

// True when the given moment falls inside ANY Taiwan election blackout.
export function isTaiwanBlackout(now: Date = new Date()): boolean {
  const today = taipeiDateString(now);
  return TAIWAN_ELECTIONS.some((e) => {
    const w = blackoutWindow(e);
    return today >= w.start && today <= w.end;
  });
}

// Republic of China (Taiwan) leaders only. The site uses country code
// "TW" for the Republic of China; Hong Kong ("HK") is a separate
// jurisdiction and is NOT covered by this rule.
export function isTaiwanLeader(countryCode: string | undefined | null): boolean {
  return countryCode === "TW";
}

// Test-only override (Li, 2026-12-09): append ?tw-blackout=1 to any URL
// to force blackout mode for that page load, so the hiding can be
// verified on the live site before Jan 2028. It only ever HIDES numbers
// (the compliant state); it can never reveal them. Read synchronously
// during render so there is no flash of numbers in test mode.
export function blackoutTestOverride(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("tw-blackout") === "1";
  } catch {
    return false;
  }
}

// The single check UI components use: date-based blackout OR test override.
export function taiwanBlackoutNow(now: Date = new Date()): boolean {
  return isTaiwanBlackout(now) || blackoutTestOverride();
}
