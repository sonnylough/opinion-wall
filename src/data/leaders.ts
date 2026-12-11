// Opinion Wall — leader seed data.
// Source: public office-holders as of late 2026, curated from Wikipedia /
// Wikidata head-of-state (P35) / head-of-government (P6) roles. This is
// the SEED roster for the site and for supabase/seed-leaders.mjs: before
// public launch, re-run supabase/seed-from-wikidata.mjs to refresh
// every entry against Wikidata and drop anyone who has left office.
// China / Republic of China naming: "China PR" (中华人民共和国) vs
// "Republic of China" (中华民国) — kept distinct everywhere, no "Taiwan".
// Photo: Wikimedia Commons 250px thumbs via Special:FilePath with an
// onError fallback to an initials card (see components/Avatar.tsx).

export type Leader = {
  slug: string;
  nameEn: string;
  nameZh: string;
  countryCode: string; // ISO alpha-2, or ORG code
  countryEn: string;
  countryZh: string;
  continent: string; // Asia | Europe | Africa | North America | South America | Oceania | Global | Regional
  roleEn: string;
  roleZh: string;
  pros: number; // seed pro votes
  cons: number; // seed con votes
  photoFile?: string; // Wikimedia Commons filename (250px thumb)
  org?: boolean;
  /** DB-added leaders only: the exact time the row was created (full
   * ISO timestamp, not just the date). Used by addedDate so a leader
   * added from the site surfaces at the very top of Newest in true
   * recency order (Li, 2026-12-08: date-only tied a just-added leader
   * with every same-day seed, so Liang Huiling / Huang Kunming sat
   * mid-list instead of first). */
  addedAt?: string;
};

/**
 * Map one leaders-table row to a Leader object (DB-driven roster,
 * Li 2026-12-07: leaders added from /admin or auto-review live in
 * the DB, not in leaders.ts). Static rows keep their seed pros/cons;
 * DB rows start at 0/0 — live votes come from the reasons table.
 */
export function leaderFromDbRow(r: {
  slug: string;
  name_en: string;
  name_zh: string | null;
  country_code: string;
  country_en: string;
  country_zh: string | null;
  continent: string;
  role_en: string;
  role_zh: string | null;
  photo_url: string | null;
  created_at: string | null;
}): Leader {
  return {
    slug: r.slug,
    nameEn: r.name_en,
    nameZh: r.name_zh || r.name_en,
    countryCode: r.country_code,
    countryEn: r.country_en,
    countryZh: r.country_zh || r.country_en,
    continent: r.continent,
    roleEn: r.role_en,
    roleZh: r.role_zh || r.role_en,
    pros: 0,
    cons: 0,
    photoFile: r.photo_url || undefined,
    org: r.continent === "Global" || r.continent === "Regional",
    // Keep the FULL timestamp (not just the date): Newest sorts by
    // this string, and a just-added leader must outrank same-day
    // seeded rows (which carry a date-only "2026-12-08"). ISO
    // timestamps sort chronologically as strings, and a longer
    // same-day timestamp sorts after the bare date, so the newest
    // addition lands first.
    addedAt: r.created_at || undefined,
  };
}

export function gradeOf(l: Leader): "S" | "A+" | "A" | "B" | "C" | "D" | "E" | "F" {
  const total = l.pros + l.cons;
  if (total === 0) return "C";
  const share = l.pros / total;
  if (share >= 0.9) return "S";
  if (share >= 0.8) return "A+";
  if (share >= 0.65) return "A";
  if (share >= 0.5) return "B";
  if (share >= 0.4) return "C";
  if (share >= 0.3) return "D";
  if (share >= 0.2) return "E";
  return "F";
}
export function proShare(l: Leader): number {
  const total = l.pros + l.cons;
  return total === 0 ? 0 : Math.round((l.pros / total) * 100);
}

// ---- Live vote helpers (launch rule: live counts only) --------------------
// A "vote" is a post (1) plus each endorsement on it: a like on a
// positive post (or a dislike on a negative post) is a positive vote;
// a like on a negative post (or a dislike on a positive post) is a
// negative vote. Static seed pros/cons are NEVER used for display.
//   pos / neg : vote-unit counts for one leader
//   share     : positive share %, 0 when there are no votes yet
//   grade     : S/A/B/C by positive share, "?" when there are no votes
export function shareFromVotes(pos: number, neg: number): number {
  const total = pos + neg;
  return total === 0 ? 0 : Math.round((pos / total) * 100);
}

export function gradeFromVotes(pos: number, neg: number): string {
  const total = pos + neg;
  if (total === 0) return "?";
  const share = pos / total;
  if (share >= 0.9) return "S";
  if (share >= 0.8) return "A+";
  if (share >= 0.65) return "A";
  if (share >= 0.5) return "B";
  if (share >= 0.4) return "C";
  if (share >= 0.3) return "D";
  if (share >= 0.2) return "E";
  return "F";
}

export function scoreFromVotes(pos: number, neg: number): number {
  return (pos - neg) * 10;
}

// ---- Detail-page title line (Muse v74) ------------------------------------
// The Muse version shows a SHORT office label + country, never the full
// role string: "Head of state · United States" (Trump), "Governor of
// California · United States" (governors keep their state), "Head of
// government · Bahamas" (prime ministers). The full role ("President of
// the United States") followed by the country repeats the country name
// and wraps — that duplication is what Li flagged. Rows whose role
// already contains " · " (Chinese leaders, US senators) are used as-is.
// The short label is derived from the stored role + country, so no
// data rows need to change.
// Detail-page title (Muse v74): short office label, e.g. "Head of
// state" — never the full role string. NO "· Country" suffix (Li,
// 2026-12-09): the national flag is shown right next to the title on
// the detail page, so the country name is redundant.
export function displayTitleEn(l: Leader): string {
  const role = l.roleEn;
  const country = l.countryEn;
  if (role.includes(" · ")) return role;
  // EU institution presidencies: the "of X" is the institution, and the
  // office is a head-of-government role (Commission/Council) or a
  // parliamentary office (Parliament) — never "Head of state".
  if (role === "President of the European Commission") return "Head of government";
  if (role === "President of the European Council") return "Head of government";
  if (role === "President of the European Parliament") return "President of the European Parliament";
  let r = role;
  if (l.continent === "Global" || l.continent === "Regional" || role.startsWith("Former ")) {
    // Org heads and former office-holders: drop the trailing " of <org/place>"
    // — the country/org name is appended by the display itself.
    const idx = r.lastIndexOf(" of ");
    if (idx > 0) r = r.slice(0, idx);
  } else {
    // Drop a trailing " of <country>" — matching the stored country
    // exactly, or as a prefix of it ("Saint Vincent" for
    // "Saint Vincent and the Grenadines"), or the longer form
    // ("United States of America" for "United States"). Governors
    // keep "of California", mayors keep "of New York City".
    const idx = r.lastIndexOf(" of ");
    if (idx > 0) {
      let suffix = r.slice(idx + 4);
      const bare = suffix.startsWith("the ") ? suffix.slice(4) : suffix;
      if (country === bare || country.startsWith(bare) || bare.startsWith(country)) {
        r = r.slice(0, idx);
      }
    }
  }
  if (r === "President") return "Head of state";
  if (r === "Prime Minister" || r === "Chancellor" || r === "Premier" || r === "Taoiseach") return "Head of government";
  // Monarchs and the Supreme Leader keep their specific title (Li,
  // 2026-12-08: Naruhito is 天皇/Emperor, not the generic "Head of
  // state"/国家元首). They fall through to just `r` below.
  // Governors and mayors keep the role as-is.
  if (r.startsWith("Governor") || r.startsWith("Mayor")) return r;
  return r;
}

const ZH_LABEL: Record<string, string> = {
  "Head of state": "国家元首",
  "Head of government": "政府首脑",
  Emperor: "天皇",
  King: "国王",
  Queen: "女王",
  Emir: "埃米尔",
  Sultan: "苏丹",
  "Supreme Leader": "最高领袖",
  Governor: "州长",
  Mayor: "市长",
  "Vice President": "副总统",
  "Secretary-General": "秘书长",
  "Secretary General": "秘书长",
  Chairman: "主席",
  "Crown Prince": "王储",
  "Former President": "前总统",
  "Former Prime Minister": "前总理",
  "Former Governor": "前州长",
  "Former Mayor": "前市长",
  "Former Chairman": "前主席",
  "Secretary of State": "国务卿",
  "Secretary of Defense": "国防部长",
  "Secretary of the Treasury": "财政部长",
  "Attorney General": "司法部长",
  Speaker: "议长",
  "Senate Majority Leader": "参议院多数党领袖",
  "Senate Minority Leader": "参议院少数党领袖",
  "House Minority Leader": "众议院少数党领袖",
  "Opposition Leader": "反对党领袖",
  Taoiseach: "总理",
  "Chief Adviser": "首席顾问",
  "Captain Regent": "执政官",
  "High Representative": "高级代表",
  "Director-General": "总干事",
  "Managing Director": "总裁",
  "Executive Director": "执行主任",
};

export function displayTitleZh(l: Leader): string {
  if (l.roleZh.includes(" · ")) return l.roleZh;
  // Governors/mayors keep the stored zh role as-is ("佛罗里达州州长"),
  // no country suffix — same rule as the English title.
  if (l.roleEn.startsWith("Governor") || l.roleEn.startsWith("Mayor")) return l.roleZh;
  // No "· Country" suffix (Li, 2026-12-09): the national flag is shown
  // right next to the title. displayTitleEn now returns the bare label,
  // so look it up directly; unknown labels fall back to the stored zh
  // role as-is (no country appended).
  const en = displayTitleEn(l);
  const zh = ZH_LABEL[en];
  if (!zh) return l.roleZh;
  return zh;
}

// US state / territory name -> flagcdn subdivision code. flagcdn serves
// state flags at https://flagcdn.com/w160/us-<code>.png (verified 200 for
// us-fl, us-ca, us-ny, us-tx).
const US_STATE_CODES: Record<string, string> = {
  Alabama: "al", Alaska: "ak", Arizona: "az", Arkansas: "ar", California: "ca",
  Colorado: "co", Connecticut: "ct", Delaware: "de", Florida: "fl", Georgia: "ga",
  Hawaii: "hi", Idaho: "id", Illinois: "il", Indiana: "in", Iowa: "ia",
  Kansas: "ks", Kentucky: "ky", Louisiana: "la", Maine: "me", Maryland: "md",
  Massachusetts: "ma", Michigan: "mi", Minnesota: "mn", Mississippi: "ms",
  Missouri: "mo", Montana: "mt", Nebraska: "ne", Nevada: "nv",
  "New Hampshire": "nh", "New Jersey": "nj", "New Mexico": "nm",
  "New York": "ny", "North Carolina": "nc", "North Dakota": "nd", Ohio: "oh",
  Oklahoma: "ok", Oregon: "or", Pennsylvania: "pa", "Rhode Island": "ri",
  "South Carolina": "sc", "South Dakota": "sd", Tennessee: "tn", Texas: "tx",
  Utah: "ut", Vermont: "vt", Virginia: "va", Washington: "wa",
  "West Virginia": "wv", Wisconsin: "wi", Wyoming: "wy",
  "District of Columbia": "dc", "Puerto Rico": "pr", Guam: "gu",
  "U.S. Virgin Islands": "vi", "American Samoa": "as",
  "Northern Mariana Islands": "mp",
};

// Subdivision flag for a leader's detail role line (Muse v74, expanded
// 2026-12-06 per Li: EVERY leader with a sub-national jurisdiction gets
// that flag — not just governors and the NYC mayor):
//   1. MAYOR (city flag) — the city name in the role.
//   2. GOVERNOR (US state flag; non-US governors fall through to the
//      region map, e.g. Anambra).
//   3. US FEDERAL LEGISLATOR (Senator / Representative) — the state after
//      " · " (e.g. "U.S. Representative · Minnesota" -> Minnesota).
//   4. NON-US SUB-NATIONAL OFFICE (Premier, First Minister, or an entity
//      president like Republika Srpska) — region flag via the map.
// National figures return null (no second flag). US state flags come from
// flagcdn (us-<code>); city and non-US region flags come from Wikimedia
// Commons (flagcdn serves no city flags and no Australian state flags,
// and us-dc is 404 there — all Commons URLs verified HTTP 302, i.e. the
// file exists, 2026-12-06).
export type SubdivFlagInfo =
  | { kind: "state"; code: string }
  | { kind: "city"; code: string; src: string; name: string }
  | { kind: "region"; code: string; src: string; name: string };

// City flags (Wikimedia Commons). Keyed by the city name as it appears
// in the English role.
const CITY_FLAGS: Record<string, { code: string; src: string }> = {
  "New York City": { code: "us-nyc", src: "https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20New%20York%20City.svg?width=80" },
  "Los Angeles": { code: "us-los-angeles", src: "https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20Los%20Angeles%2C%20California.svg?width=80" },
  Chicago: { code: "us-chicago", src: "https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20Chicago%2C%20Illinois.svg?width=80" },
  "Washington, D.C.": { code: "us-dc", src: "https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20Washington%2C%20D.C..svg?width=80" },
  Boston: { code: "us-boston", src: "https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20Boston%2C%20Massachusetts.svg?width=80" },
  "San Francisco": { code: "us-san-francisco", src: "https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20San%20Francisco%2C%20California.svg?width=80" },
  Warsaw: { code: "pl-warsaw", src: "https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20Warsaw.svg?width=80" },
};

// Non-US subdivision flags (Wikimedia Commons). Keyed by the subdivision
// name as it appears in the English role.
const REGION_FLAGS: Record<string, { code: string; src: string }> = {
  Anambra: { code: "ng-anambra", src: "https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20Anambra.svg?width=80" },
  "New South Wales": { code: "au-nsw", src: "https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20New%20South%20Wales.svg?width=80" },
  Victoria: { code: "au-vic", src: "https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20Victoria%20(state).svg?width=80" },
  "Republika Srpska": { code: "ba-srpska", src: "https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20Republika%20Srpska.svg?width=80" },
};

// Display name for a subdivision code ("us-ca" -> "California",
// "us-nyc" -> "New York City", "au-nsw" -> "New South Wales") — used for
// the filter button label.
export function subdivName(code: string): string {
  for (const [name, f] of Object.entries(CITY_FLAGS)) if (f.code === code) return name;
  for (const [name, f] of Object.entries(REGION_FLAGS)) if (f.code === code) return name;
  const entry = Object.entries(US_STATE_CODES).find(([, abbr]) => `us-${abbr}` === code);
  return entry ? entry[0] : code;
}

export function subdivisionOf(l: Leader): SubdivFlagInfo | null {
  const role = l.roleEn;
  // Former office holders get NO subdivision flag (Li, 2026-12-06):
  // the site lists current office holders only, so a "Former Mayor /
  // Governor / …" is not shown with a subdivision flag. (Whether former
  // mayors stay in the roster at all is deferred — "以后再说".)
  if (/^former\b/i.test(role)) return null;
  const longestFirst = (names: string[]) => [...names].sort((a, b) => b.length - a.length);
  // 1) MAYOR FIRST — a mayor's city flag, not the state flag (so the NYC
  // mayor gets the NYC flag, not the New York State flag).
  if (/mayor/i.test(role) || l.roleZh.includes("市长")) {
    for (const name of longestFirst(Object.keys(CITY_FLAGS))) {
      if (role.includes(name)) {
        const f = CITY_FLAGS[name];
        return { kind: "city", code: f.code, src: f.src, name };
      }
    }
    return null;
  }
  // 2) GOVERNOR — US state flag; a non-US governor (e.g. Anambra) falls
  // through to the region map below.
  if (/governor/i.test(role) || l.roleZh.includes("州长")) {
    const m = /^Governor of (.+)$/.exec(role);
    if (m && US_STATE_CODES[m[1]]) return { kind: "state", code: `us-${US_STATE_CODES[m[1]]}` };
    // Longest-name-first fallback (e.g. "West Virginia" before "Virginia").
    for (const name of longestFirst(Object.keys(US_STATE_CODES))) {
      if (role.includes(name)) return { kind: "state", code: `us-${US_STATE_CODES[name]}` };
    }
  }
  // 3) LEGISLATOR (Senator / Senate / Representative / Assembly) —
  // the state sits after " · " (e.g. "U.S. Representative ·
  // Minnesota") or inside the role (e.g. "Member of the New York
  // State Senate from the 17th district"). "Senate" matters: a state
  // senator's role says "State Senate", not "Senator" — matching only
  // "senator" left NY State Senator Steve Chan / 陳學理 with no flag
  // (Li, 2026-12-09). "Assembly" covers state assembly members the
  // same way. If no US state name is in the role, no flag is returned
  // (so e.g. a UN General Assembly role is unaffected).
  if (/senator|senate|representative|assembly/i.test(role)) {
    const m = / · (.+)$/.exec(role);
    if (m && US_STATE_CODES[m[1]]) return { kind: "state", code: `us-${US_STATE_CODES[m[1]]}` };
    for (const name of longestFirst(Object.keys(US_STATE_CODES))) {
      if (role.includes(name)) return { kind: "state", code: `us-${US_STATE_CODES[name]}` };
    }
  }
  // 4) NON-US SUB-NATIONAL OFFICE — Premier, First Minister, or an entity
  // president (e.g. Republika Srpska). Only these office types consult
  // the region map, so a bare country name never matches by accident.
  if (/premier|first minister|republika srpska/i.test(role)) {
    for (const name of longestFirst(Object.keys(REGION_FLAGS))) {
      if (role.includes(name)) {
        const f = REGION_FLAGS[name];
        return { kind: "region", code: f.code, src: f.src, name };
      }
    }
  }
  // 5) CITY COUNCIL — a city council member's city flag, not the state
  //    flag (Li, 2026-12-09: the NYC Council member gets the NYC flag,
  //    like the NYC mayor). Only fires when the role names a city in
  //    CITY_FLAGS, so national/regional councils (European Council,
  //    Federation Council, Security Council, Legislative Council,
  //    Federal Councillor) are unaffected — none of them names a city
  //    in CITY_FLAGS.
  if (/council/i.test(role) || l.roleZh.includes("市議會") || l.roleZh.includes("市议会") || l.roleZh.includes("市議員") || l.roleZh.includes("市议员")) {
    for (const name of longestFirst(Object.keys(CITY_FLAGS))) {
      if (role.includes(name)) {
        const f = CITY_FLAGS[name];
        return { kind: "city", code: f.code, src: f.src, name };
      }
    }
  }
  return null;
}

// Flag emoji from an ISO alpha-2 code (regional indicators). Orgs and
// unknown codes fall back to a globe; EU renders as the EU flag.
export function flagEmoji(cc: string): string {
  if (!cc) return "🌐";
  if (cc === "UN") return "🌐";
  if (/^[A-Z]{2}$/.test(cc)) {
    return String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0)));
  }
  return "🌐";
}

type Row = [
  slug: string,
  nameEn: string,
  nameZh: string,
  cc: string,
  countryEn: string,
  countryZh: string,
  continent: string,
  roleEn: string,
  roleZh: string,
  pros: number,
  cons: number,
  photoFile?: string,
];

function build(rows: Row[]): Leader[] {
  return rows.map((r) => ({
    slug: r[0], nameEn: r[1], nameZh: r[2], countryCode: r[3],
    countryEn: r[4], countryZh: r[5], continent: r[6],
    roleEn: r[7], roleZh: r[8], pros: r[9], cons: r[10], photoFile: r[11],
  }));
}

// ---- United States (pinned on the homepage) ----
const US: Row[] = [
  ["donald-trump", "Donald Trump", "唐纳德·特朗普", "US", "United States", "美国", "North America", "President of the United States", "美国总统", 124, 96, "Official Presidential Portrait of President Donald J. Trump (2025) (3x4).jpg"],
  ["jd-vance", "JD Vance", "J·D·万斯", "US", "United States", "美国", "North America", "Vice President of the United States", "美国副总统", 58, 41, "March_2026_Official_Vice_Presidential_Portrait_of_JD_Vance_(medium_crop)_(2).jpg"],
  ["elizabeth-warren", "Elizabeth Warren", "伊丽莎白·沃伦", "US", "United States", "美国", "North America", "United States Senator · Massachusetts", "美国参议员 · 马萨诸塞州", 47, 22, "Elizabeth_Warren_(49375200863)_(cropped).jpg"],
  ["ron-desantis", "Ron DeSantis", "罗恩·德桑蒂斯", "US", "United States", "美国", "North America", "Governor of Florida", "佛罗里达州州长", 39, 31, "Ron_DeSantis_official_photo.jpg"],
  ["gavin-newsom", "Gavin Newsom", "加文·纽森", "US", "United States", "美国", "North America", "Governor of California", "加利福尼亚州州长", 44, 38, "Governor_of_California_Gavin_Newsom_(cropped_3x4).jpg"],
  ["zohran-mamdani", "Zohran Mamdani", "佐赫兰·马姆达尼", "US", "United States", "美国", "North America", "Mayor of New York City", "纽约市市长", 36, 18, "Zohran_Mamdani_05.25.25_(b)_(cropped).jpg"],
  ["mike-johnson", "Mike Johnson", "迈克·约翰逊", "US", "United States", "美国", "North America", "Speaker of the House", "众议院议长", 21, 19, "Speaker_Mike_Johnson_Official_Portrait_(cropped)(b).jpg"],
  ["chuck-schumer", "Chuck Schumer", "查克·舒默", "US", "United States", "美国", "North America", "Senate Minority Leader", "参议院少数党领袖", 18, 24, "Chuck_Schumer_official_photo.jpg"],
  ["hakeem-jeffries", "Hakeem Jeffries", "哈基姆·杰弗里斯", "US", "United States", "美国", "North America", "House Minority Leader", "众议院少数党领袖", 16, 14, "Rep-Hakeem-Jeffries-Official-Portrait_(cropped).jpg"],
  ["john-thune", "John Thune", "约翰·图恩", "US", "United States", "美国", "North America", "Senate Majority Leader", "参议院多数党领袖", 14, 12, "John_Thune_117th_Congress_portrait.jpg"],
  ["marco-rubio", "Marco Rubio", "马尔科·鲁比奥", "US", "United States", "美国", "North America", "Secretary of State", "国务卿", 22, 26, "Official_portrait_of_Secretary_Marco_Rubio_(cropped)(2).jpg"],
  ["pete-hegseth", "Pete Hegseth", "皮特·赫格塞斯", "US", "United States", "美国", "North America", "Secretary of Defense", "国防部长", 17, 23, "Pete_Hegseth_Official_Portrait.jpg"],
  ["scott-bessent", "Scott Bessent", "斯科特·贝森特", "US", "United States", "美国", "North America", "Secretary of the Treasury", "财政部长", 12, 11, "Official_portrait_of_Treasury_Secretary_Scott_Bessent_(borderless)_(cropped).jpg"],
  ["pam-bondi", "Pam Bondi", "帕姆·邦迪", "US", "United States", "美国", "North America", "Attorney General", "司法部长", 15, 19, "Pam_Bondi_official_portrait_(cropped)(2).jpg"],
  ["kristi-noem", "Kristi Noem", "克里斯蒂·诺姆", "US", "United States", "美国", "North America", "Secretary of Homeland Security", "国土安全部长", 13, 21, "Official_Portrait_of_Secretary_Kristi_Noem.jpg"],
  ["robert-kennedy-jr", "Robert F. Kennedy Jr.", "小罗伯特·F·肯尼迪", "US", "United States", "美国", "North America", "Secretary of Health and Human Services", "卫生与公众服务部长", 19, 25, "Robert_F._Kennedy_Jr.,_official_portrait_(2025)_(cropped_3-4)_(b).jpg"],
  ["bernie-sanders", "Bernie Sanders", "伯尼·桑德斯", "US", "United States", "美国", "North America", "United States Senator · Vermont", "美国参议员 · 佛蒙特州", 41, 15, "Bernie_Sanders_February_2026_(cropped).jpg"],
  ["ted-cruz", "Ted Cruz", "泰德·克鲁兹", "US", "United States", "美国", "North America", "United States Senator · Texas", "美国参议员 · 得克萨斯州", 18, 29, "Ted_Cruz_official_116th_portrait_(3x4_cropped).jpg"],
  ["alexandria-ocasio-cortez", "Alexandria Ocasio-Cortez", "亚历山德里娅·奥卡西奥-科尔特斯", "US", "United States", "美国", "North America", "U.S. Representative · New York", "美国众议员 · 纽约州", 33, 21, "Alexandria_Ocasio-Cortez_Official_Portrait.jpg"],
  ["ilhan-omar", "Ilhan Omar", "伊尔汉·奥马尔", "US", "United States", "美国", "North America", "U.S. Representative · Minnesota", "美国众议员 · 明尼苏达州", 0, 0, "Ilhan Omar, official portrait, 116th Congress (cropped) A.jpg"],
  ["greg-abbott", "Greg Abbott", "格雷格·阿博特", "US", "United States", "美国", "North America", "Governor of Texas", "得克萨斯州州长", 16, 22, "Greg_Abbott_at_NASA_2024_(3x4_cropped).jpg"],
  ["kathy-hochul", "Kathy Hochul", "凯西·霍楚尔", "US", "United States", "美国", "North America", "Governor of New York", "纽约州州长", 12, 15, "Kathy_Hochul_2026.jpg"],
  ["josh-shapiro", "Josh Shapiro", "乔什·夏皮罗", "US", "United States", "美国", "North America", "Governor of Pennsylvania", "宾夕法尼亚州州长", 14, 9, "Gov._Shapiro.jpg"],
  ["wes-moore", "Wes Moore", "韦斯·摩尔", "US", "United States", "美国", "North America", "Governor of Maryland", "马里兰州州长", 11, 7, "Wes_Moore_Official_Governor_Portrait.jpg"],
  ["andy-beshear", "Andy Beshear", "安迪·贝希尔", "US", "United States", "美国", "North America", "Governor of Kentucky", "肯塔基州州长", 13, 8, "Andy_Beshear_in_April_2026_(cropped_2).jpg"],
  ["jared-polis", "Jared Polis", "贾里德·波利斯", "US", "United States", "美国", "North America", "Governor of Colorado", "科罗拉多州州长", 10, 8, "Jared_Polis_in_2026.jpg"],
  ["maura-healey", "Maura Healey", "莫拉·希利", "US", "United States", "美国", "North America", "Governor of Massachusetts", "马萨诸塞州州长", 9, 8, "Maura_Healey,_official_portrait,_governor.jpg"],
  ["tim-walz", "Tim Walz", "蒂姆·沃尔兹", "US", "United States", "美国", "North America", "Governor of Minnesota", "明尼苏达州州长", 12, 13, "Governor_Tim_Walz_2026.jpg"],
  ["j-b-pritzker", "J. B. Pritzker", "J·B·普里茨克", "US", "United States", "美国", "North America", "Governor of Illinois", "伊利诺伊州州长", 11, 10, "Governor_JB_Pritzker_Official_Portrait.jpg"],
  ["gretchen-whitmer", "Gretchen Whitmer", "格雷琴·惠特默", "US", "United States", "美国", "North America", "Governor of Michigan", "密歇根州州长", 13, 12, "8R4A9872_(53367444225)_(Whitmer1).jpg"],
  ["glenn-youngkin", "Glenn Youngkin", "格伦·杨金", "US", "United States", "美国", "North America", "Governor of Virginia", "弗吉尼亚州州长", 9, 11, "Youngkin_Governor_Portrait.jpg"],
];

// ---- China PR / Republic of China (kept distinct) ----
const CN: Row[] = [
  ["xi-jinping", "Xi Jinping", "习近平", "CN", "China PR", "中华人民共和国", "Asia", "Head of state · China PR", "国家元首 · 中华人民共和国", 88, 34, "Xi Jinping in 2025.jpg"],
  ["li-qiang", "Li Qiang", "李强", "CN", "China PR", "中华人民共和国", "Asia", "Head of government · China PR", "政府首脑 · 中华人民共和国", 41, 19, "Li_Qiang,_Premier_of_the_People's_Republic_of_China_on_October_27,_2025_(cropped).jpg"],
  ["wang-xinwei", "Wang Xinwei", "王新伟", "CN", "China PR", "中华人民共和国", "Asia", "Governor of Liaoning", "辽宁省省长", 0, 0],
  ["lai-ching-te", "Lai Ching-te", "赖清德", "TW", "Republic of China", "中华民国", "Asia", "Head of state · Republic of China", "国家元首 · 中华民国", 22, 31, "賴清德總統_1.jpg"],
  ["cho-jung-tai", "Cho Jung-tai", "卓荣泰", "TW", "Republic of China", "中华民国", "Asia", "Head of government · Republic of China", "政府首脑 · 中华民国", 9, 14, "卓榮泰院長_2.jpg"],
  ["cheng-li-chiun", "Cheng Li-chiun", "郑丽君", "TW", "Republic of China", "中华民国", "Asia", "Vice Premier of the Republic of China", "行政院副院长", 0, 0, "Cheng Li-chiun from VOA.jpg"],
  ["lin-chia-lung", "Lin Chia-lung", "林佳龙", "TW", "Republic of China", "中华民国", "Asia", "Minister of Foreign Affairs", "外交部长", 0, 0, "林佳龍部長.jpg"],
  ["wellington-koo", "Wellington Koo", "顾立雄", "TW", "Republic of China", "中华民国", "Asia", "Minister of National Defense", "国防部长", 0, 0, "Koo Li-Hsiung-1-by Ring Chang (cropped).JPG"],
  ["chuang-tsui-yun", "Chuang Tsui-yun", "庄翠云", "TW", "Republic of China", "中华民国", "Asia", "Minister of Finance", "财政部长", 0, 0, "莊翠雲部長肖像.jpg"],
  ["liu-shyh-fang", "Liu Shyh-fang", "刘世芳", "TW", "Republic of China", "中华民国", "Asia", "Minister of the Interior", "内政部长", 0, 0, "立法委員劉世芳.jpg"],
  ["chiang-wan-an", "Chiang Wan-an", "蒋万安", "TW", "Republic of China", "中华民国", "Asia", "Mayor of Taipei", "台北市市长", 0, 0, "Wan-An Jiang Portrait 20150613.jpg"],
  ["hou-yu-ih", "Hou Yu-ih", "侯友宜", "TW", "Republic of China", "中华民国", "Asia", "Mayor of New Taipei", "新北市市长", 0, 0, "Hou Yu-ih election infobox.jpg"],
  ["lu-shiow-yen", "Lu Shiow-yen", "卢秀燕", "TW", "Republic of China", "中华民国", "Asia", "Mayor of Taichung", "台中市市长", 0, 0, "Lu Shiow-yen (cropped).jpg"],
  ["chen-chi-mai", "Chen Chi-mai", "陈其迈", "TW", "Republic of China", "中华民国", "Asia", "Mayor of Kaohsiung", "高雄市市长", 0, 0, "Chen Chi-Mai from VOA (1).jpg"],
  ["huang-wei-che", "Huang Wei-che", "黄伟哲", "TW", "Republic of China", "中华民国", "Asia", "Mayor of Tainan", "台南市市长", 0, 0, "Huang Wei-cher from VOA.jpg"],
  ["chang-san-cheng", "Chang San-cheng", "张善政", "TW", "Republic of China", "中华民国", "Asia", "Mayor of Taoyuan", "桃园市市长", 0, 0, "張副院長善政.jpg"],
  ["cheng-li-wun", "Cheng Li-wun", "郑丽文", "TW", "Republic of China", "中华民国", "Asia", "Chairperson of the Kuomintang", "中国国民党主席", 0, 0, "2025.11.08 50年代白色恐怖政治受難者追思慰靈大會 10 (cropped).jpg"],
  ["huang-kuo-chang", "Huang Kuo-chang", "黄国昌", "TW", "Republic of China", "中华民国", "Asia", "Chairman of the Taiwan People's Party", "台湾民众党主席", 0, 0, "黃國昌委員.jpg"],
  ["fu-kun-chi", "Fu Kun-chi", "傅崐萁", "TW", "Republic of China", "中华民国", "Asia", "Member of the Legislative Yuan", "立法委员", 0, 0, "第10屆立法委員傅崐萁.jpg"],
];

// ---- G20 / major world leaders ----
const WORLD1: Row[] = [
  ["vladimir-putin", "Vladimir Putin", "弗拉基米尔·普京", "RU", "Russia", "俄罗斯", "Europe", "President of Russia", "俄罗斯总统", 52, 71, "Vladimir_Putin_(2026_02_23)_(cropped).jpg"],
  ["mikhail-mishustin", "Mikhail Mishustin", "米哈伊尔·米舒斯京", "RU", "Russia", "俄罗斯", "Europe", "Prime Minister of Russia", "俄罗斯总理", 0, 0, "Mikhail Mishustin (2026-02-25).jpg"],
  ["sergey-lavrov", "Sergey Lavrov", "谢尔盖·拉夫罗夫", "RU", "Russia", "俄罗斯", "Europe", "Minister of Foreign Affairs", "俄罗斯外交部长", 0, 0, "Сергей Лавров (29-05-2025) (cropped).jpg"],
  ["andrey-belousov", "Andrey Belousov", "安德烈·别洛乌索夫", "RU", "Russia", "俄罗斯", "Europe", "Minister of Defence", "俄罗斯国防部长", 0, 0, "Belousov-HR.jpg"],
  ["anton-siluanov", "Anton Siluanov", "安东·西卢安诺夫", "RU", "Russia", "俄罗斯", "Europe", "Deputy Prime Minister and Minister of Finance", "副总理兼财政部长", 0, 0, "Anton Siluanov (2019-09-25).jpg"],
  ["sergey-sobyanin", "Sergey Sobyanin", "谢尔盖·谢苗诺维奇·索比亚宁", "RU", "Russia", "俄罗斯", "Europe", "Mayor of Moscow", "莫斯科市市长", 0, 0, "Sergey Sobyanin 2018 official portrait.jpg"],
  ["valentina-matviyenko", "Valentina Matviyenko", "瓦伦蒂娜·马特维严科", "RU", "Russia", "俄罗斯", "Europe", "Chairwoman of the Federation Council", "联邦委员会主席", 0, 0, "Валентина Матвиенко (17-03-2025) (cropped).jpg"],
  ["vyacheslav-volodin", "Vyacheslav Volodin", "维亚切斯拉夫·沃洛金", "RU", "Russia", "俄罗斯", "Europe", "Chairman of the State Duma", "国家杜马主席", 0, 0, "Vyacheslav Volodin (15-01-2024).jpg"],
  ["dmitry-medvedev", "Dmitry Medvedev", "德米特里·梅德韦杰夫", "RU", "Russia", "俄罗斯", "Europe", "Deputy Chairman of the Security Council", "安全会议副主席", 0, 0, "Dmitry Medvedev and Li Keqiang 20191101 (cropped-2).jpg"],
  ["volodymyr-zelenskyy", "Volodymyr Zelenskyy", "弗拉基米尔·泽连斯基", "UA", "Ukraine", "乌克兰", "Europe", "President of Ukraine", "乌克兰总统", 68, 29, "Volodymyr_Zelensky_2022_official_portrait_(cropped).jpg"],
  ["serhii-koretskyi", "Serhii Koretskyi", "谢尔盖·科列茨基", "UA", "Ukraine", "乌克兰", "Europe", "Prime Minister of Ukraine", "乌克兰总理", 0, 0, "Корецький Сергій.webp"],
  ["denys-shmyhal", "Denys Shmyhal", "杰尼斯·什梅加尔", "UA", "Ukraine", "乌克兰", "Europe", "Deputy Prime Minister and Minister of Energy", "副总理兼能源部长", 0, 0, "Министр обороны Украины Денис Шмыгаль (cropped).jpg"],
  ["andriy-sybiha", "Andrii Sybiha", "安德里·西比哈", "UA", "Ukraine", "乌克兰", "Europe", "Minister of Foreign Affairs", "乌克兰外交部长", 0, 0, "Andrii Sybiha in Kyiv, Ukraine on 11 September 2024 (cropped).jpg"],
  ["rustem-umerov", "Rustem Umerov", "鲁斯捷姆·乌梅罗夫", "UA", "Ukraine", "乌克兰", "Europe", "Head of the Foreign Intelligence Service", "对外情报局局长", 0, 0, "Rustem Umerov in 2024 (cropped).jpg"],
  ["kyrylo-budanov", "Kyrylo Budanov", "基里洛·布达诺夫", "UA", "Ukraine", "乌克兰", "Europe", "Head of the Office of the President", "总统办公室主任", 0, 0, "Кирило Буданов фото.jpg"],
  ["ruslan-stefanchuk", "Ruslan Stefanchuk", "鲁斯兰·斯特凡丘克", "UA", "Ukraine", "乌克兰", "Europe", "Chairman of the Verkhovna Rada", "最高拉达主席", 0, 0, "Ruslan Stefanchuk podium (cropped).jpg"],
  ["vitali-klitschko", "Vitali Klitschko", "维塔利·克利奇科", "UA", "Ukraine", "乌克兰", "Europe", "Mayor of Kyiv", "基辅市市长", 0, 0, "Vitali Klitschko in 2024.jpg"],
  ["emmanuel-macron", "Emmanuel Macron", "埃马纽埃尔·马克龙", "FR", "France", "法国", "Europe", "President of France", "法国总统", 31, 44, "Emmanuel_Macron_2025_(cropped).jpg"],
  ["sebastien-lecornu", "Sébastien Lecornu", "塞巴斯蒂安·勒科尔尼", "FR", "France", "法国", "Europe", "Prime Minister of France", "法国总理", 0, 0, "Sébastien Lecornu 2024 (2x3 crop).jpg"],
  ["jean-noel-barrot", "Jean-Noël Barrot", "让-诺埃尔·巴罗", "FR", "France", "法国", "Europe", "Minister for Europe and Foreign Affairs", "法国外交部长", 0, 0, "Jean-Noël Barrot 2024 (cropped).jpg"],
  ["laurent-nunez", "Laurent Nuñez", "洛朗·努涅斯", "FR", "France", "法国", "Europe", "Minister of the Interior", "法国内政部长", 0, 0, "Nunez Beauvau (cropped).jpg"],
  ["catherine-vautrin", "Catherine Vautrin", "卡特琳·沃特兰", "FR", "France", "法国", "Europe", "Minister of Defence", "法国国防部长", 0, 0, "Vautrin 1503548.jpg"],
  ["roland-lescure", "Roland Lescure", "罗兰·莱斯屈尔", "FR", "France", "法国", "Europe", "Minister of Finance", "法国财政部长", 0, 0, "Visit of Roland Lescure, Minister attached to the French Minister for Economics, to the European Commission - 2022 (cropped).jpg"],
  ["gerald-darmanin", "Gérald Darmanin", "热拉尔德·达尔马宁", "FR", "France", "法国", "Europe", "Minister of Justice", "法国司法部长", 0, 0, "Gérald Darmanin in 2022.jpg"],
  ["bruno-retailleau", "Bruno Retailleau", "布律诺·勒塔约", "FR", "France", "法国", "Europe", "President of The Republicans", "共和党主席", 0, 0, "Bruno Retailleau - Ministre de l'Intérieur français (cropped).jpg"],
  ["jordan-bardella", "Jordan Bardella", "若尔丹·巴尔代拉", "FR", "France", "法国", "Europe", "President of the National Rally", "国民联盟主席", 0, 0, "Jordan Bardella - Strasbourg European Parliament September 2022 (Cropped).jpg"],
  ["marine-le-pen", "Marine Le Pen", "马琳·勒庞", "FR", "France", "法国", "Europe", "Leader of the National Rally National Assembly Group", "国民联盟国民议会党团领袖", 0, 0, "Marine Le Pen 2025 (cropped).jpg"],
  ["gabriel-attal", "Gabriel Attal", "加布里埃尔·阿塔尔", "FR", "France", "法国", "Europe", "General Secretary of Renaissance", "复兴党总书记", 0, 0, "Gabriel Attal 2025 (close crop).jpg"],
  ["laurent-wauquiez", "Laurent Wauquiez", "洛朗·沃基耶", "FR", "France", "法国", "Europe", "President of The Republicans group in the National Assembly", "国民议会共和党党团主席", 0, 0, "Laurent Wauquiez at the European People's Party Summit, Brussels 2018.jpg"],
  ["yael-braun-pivet", "Yaël Braun-Pivet", "娅埃尔·布朗-皮韦", "FR", "France", "法国", "Europe", "President of the National Assembly", "国民议会议长", 0, 0, "Yaël Braun-Pivet 4colonnes 19182.jpg"],
  ["gerard-larcher", "Gérard Larcher", "热拉尔·拉尔谢", "FR", "France", "法国", "Europe", "President of the Senate", "法国参议院议长", 0, 0, "Portrait G. Larcher 2014 (cropped).jpg"],
  ["friedrich-merz", "Friedrich Merz", "弗里德里希·默茨", "DE", "Germany", "德国", "Europe", "Chancellor of Germany", "德国总理", 24, 26, "2024-08-21_Friedrich_Merz_in_Erfurt_2024_STP_3041_by_Stepro_(3x4_cropped).jpg"],
  ["frank-walter-steinmeier", "Frank-Walter Steinmeier", "弗兰克-瓦尔特·施泰因迈尔", "DE", "Germany", "德国", "Europe", "President of Germany", "德国总统", 18, 9, "Frank-Walter_Steinmeier_2026.jpeg"],
  ["lars-klingbeil", "Lars Klingbeil", "拉尔斯·克林拜尔", "DE", "Germany", "德国", "Europe", "Vice Chancellor and Minister of Finance", "副总理兼财政部长", 0, 0, "Wahlkampf Landtagswahl NRW 2022 - SPD - Roncalliplatz Köln 2022-05-13-4265 (cropped).jpg"],
  ["johann-wadephul", "Johann Wadephul", "约翰·瓦德普尔", "DE", "Germany", "德国", "Europe", "Minister of Foreign Affairs", "德国外交部长", 0, 0, "Wadephul, Johann-1249.jpg"],
  ["alexander-dobrindt", "Alexander Dobrindt", "亚历山大·多布林德特", "DE", "Germany", "德国", "Europe", "Minister of the Interior", "德国内政部长", 0, 0, "Alexander Dobrindt 2011.JPG"],
  ["boris-pistorius", "Boris Pistorius", "鲍里斯·皮斯托里乌斯", "DE", "Germany", "德国", "Europe", "Minister of Defence", "德国国防部长", 0, 0, "2025-05-05 Unterzeichnung des Koalitionsvertrages der 21. Wahlperiode des Bundestages by Sandro Halank–036.jpg"],
  ["alice-weidel", "Alice Weidel", "爱丽丝·威德尔", "DE", "Germany", "德国", "Europe", "Co-leader of Alternative for Germany", "德国选择党联合主席", 0, 0, "Alice Weidel at CPAC Hungary.jpg"],
  ["tino-chrupalla", "Tino Chrupalla", "蒂诺·克鲁帕拉", "DE", "Germany", "德国", "Europe", "Co-leader of Alternative for Germany", "德国选择党联合主席", 0, 0, "Tino Chrupalla, 2020 (cropped).jpg"],
  ["julia-klockner", "Julia Klöckner", "尤利娅·克勒克纳", "DE", "Germany", "德国", "Europe", "President of the Bundestag", "联邦议院议长", 0, 0, "Julia Klöckner 2016.tif"],
  ["markus-soder", "Markus Söder", "马库斯·索德", "DE", "Germany", "德国", "Europe", "Minister-President of Bavaria", "巴伐利亚州州长", 0, 0, "2023-10-08 Wahlabend Bayern by Sandro Halank–052.jpg"],
  ["hendrik-wust", "Hendrik Wüst", "亨德里克·维斯特", "DE", "Germany", "德国", "Europe", "Minister-President of North Rhine-Westphalia", "北莱茵-威斯特法伦州州长", 0, 0, "Eröffnung ICE-Instandhaltungswerk Köln-Nippes-9251 (cropped).jpg"],
  ["charles-iii", "Charles III", "查尔斯三世", "GB", "United Kingdom", "英国", "Europe", "King of the United Kingdom", "英国国王", 34, 12, "King_Charles_III_(July_2023).jpg"],
  ["andy-burnham", "Andy Burnham", "安迪·伯纳姆", "GB", "United Kingdom", "英国", "Europe", "Prime Minister of the United Kingdom", "英国首相", 0, 0, "Prime Minister Andy Burnham portrait (cropped).jpg"],
  ["john-healey", "John Healey", "约翰·希利", "GB", "United Kingdom", "英国", "Europe", "Chancellor of the Exchequer", "英国财政大臣", 0, 0, "Official portrait of John Healey crop 2.jpg"],
  ["ed-miliband", "Ed Miliband", "埃德·米利班德", "GB", "United Kingdom", "英国", "Europe", "Secretary of State for Foreign, Commonwealth and Development Affairs", "英国外交大臣", 0, 0, "Official portrait of Rt Hon Edward Miliband MP crop 2.jpg"],
  ["yvette-cooper", "Yvette Cooper", "伊薇特·库珀", "GB", "United Kingdom", "英国", "Europe", "Secretary of State for Health and Social Care", "英国卫生大臣", 0, 0, "Yvette Cooper Official Cabinet Portrait, September 2025 (cropped).jpg"],
  ["shabana-mahmood", "Shabana Mahmood", "沙巴纳·马哈茂德", "GB", "United Kingdom", "英国", "Europe", "Secretary of State for the Home Department", "英国内政大臣", 0, 0, "Shabana Mahmood Official Cabinet Portrait, September 2025 (cropped).jpg"],
  ["wes-streeting", "Wes Streeting", "韦斯·斯特里廷", "GB", "United Kingdom", "英国", "Europe", "Secretary of State for Defence", "英国国防大臣", 0, 0, "The-Rt-Hon-Wes-Streeting-MP (cropped2).jpg"],
  ["louise-haigh", "Louise Haigh", "路易丝·黑格", "GB", "United Kingdom", "英国", "Europe", "First Secretary of State", "英国第一国务大臣", 0, 0, "Official portrait of Louise Haigh crop 2.jpg"],
  ["angela-rayner", "Angela Rayner", "安杰拉·雷纳", "GB", "United Kingdom", "英国", "Europe", "Secretary of State for Housing, Communities and Local Government", "英国住房大臣", 0, 0, "Official portrait of Angela Rayner MP crop 2, 2024.jpg"],
  ["kemi-badenoch", "Kemi Badenoch", "凯米·巴德诺赫", "GB", "United Kingdom", "英国", "Europe", "Leader of the Conservative Party", "保守党党首", 0, 0, "Official portrait of Kemi Badenoch MP crop 2, 2024.jpg"],
  ["nigel-farage", "Nigel Farage", "奈杰尔·法拉奇", "GB", "United Kingdom", "英国", "Europe", "Leader of Reform UK", "改革党党首", 0, 0, "Nigel Farage (45718080574) (cropped).jpg"],
  ["ed-davey", "Ed Davey", "爱德·戴维", "GB", "United Kingdom", "英国", "Europe", "Leader of the Liberal Democrats", "自由民主党党首", 0, 0, "Official portrait of Ed Davey MP crop 2, 2024.jpg"],
  ["sadiq-khan", "Sadiq Khan", "萨迪克·汗", "GB", "United Kingdom", "英国", "Europe", "Mayor of London", "伦敦市长", 0, 0, "Official portrait of Lord Khan of Tooting crop 2.jpg"],
  ["lindsay-hoyle", "Lindsay Hoyle", "林赛·霍伊尔", "GB", "United Kingdom", "英国", "Europe", "Speaker of the House of Commons", "英国下议院议长", 0, 0, "Official portrait of Rt Hon Sir Lindsay Hoyle MP crop 2.jpg"],
  ["john-swinney", "John Swinney", "约翰·斯文尼", "GB", "United Kingdom", "英国", "Europe", "First Minister of Scotland", "苏格兰首席大臣", 0, 0, "John Swinney - First Minister (53720492021) (cropped).jpg"],
  ["giorgia-meloni", "Giorgia Meloni", "乔治娅·梅洛尼", "IT", "Italy", "意大利", "Europe", "Prime Minister of Italy", "意大利总理", 33, 27, "Giorgia_Meloni_Official_2024_(cropped).jpg"],
  ["antonio-tajani", "Antonio Tajani", "安东尼奥·塔亚尼", "IT", "Italy", "意大利", "Europe", "Deputy Prime Minister and Minister of Foreign Affairs", "副总理兼外交部长", 0, 0, "Antonio Tajani 2025.jpg"],
  ["giancarlo-giorgetti", "Giancarlo Giorgetti", "詹卡洛·乔尔杰蒂", "IT", "Italy", "意大利", "Europe", "Minister of Economy and Finance", "经济财政部长", 0, 0, "Giancarlo Giorgetti at the Eurogroup meeting - December 2023 (01) (cropped).jpg"],
  ["guido-crosetto", "Guido Crosetto", "圭多·克罗塞托", "IT", "Italy", "意大利", "Europe", "Minister of Defence", "意大利国防部长", 0, 0, "Guido Crosetto foto ufficiale (cropped).jpg"],
  ["matteo-piantedosi", "Matteo Piantedosi", "马泰奥·皮安泰多西", "IT", "Italy", "意大利", "Europe", "Minister of the Interior", "意大利内政部长", 0, 0, "Matteo Piantedosi.png"],
  ["elly-schlein", "Elly Schlein", "埃莉·施莱因", "IT", "Italy", "意大利", "Europe", "Secretary of the Democratic Party", "民主党书记", 0, 0, "Elly Schlein 2023 (cropped).jpg"],
  ["ignazio-la-russa", "Ignazio La Russa", "伊尼亚齐奥·拉鲁萨", "IT", "Italy", "意大利", "Europe", "President of the Senate", "意大利参议院议长", 0, 0, "Ignazio La Russa at Salone Nautico Venezia 2025 (3x4 cropped).jpg"],
  ["roberto-gualtieri", "Roberto Gualtieri", "罗伯托·瓜尔蒂耶里", "IT", "Italy", "意大利", "Europe", "Mayor of Rome", "罗马市市长", 0, 0, "Gualtieri, Roberto-9790.jpg"],
  ["giuseppe-sala", "Giuseppe Sala", "朱塞佩·萨拉", "IT", "Italy", "意大利", "Europe", "Mayor of Milan", "米兰市市长", 0, 0, "Beppe Sala.jpg"],
  ["pedro-sanchez", "Pedro Sánchez", "佩德罗·桑切斯", "ES", "Spain", "西班牙", "Europe", "Prime Minister of Spain", "西班牙首相", 26, 30, "Pedro_Sánchez_2026_Portrait_(3x4_cropped).jpg"],
  ["yolanda-diaz", "Yolanda Díaz", "约兰达·迪亚斯", "ES", "Spain", "西班牙", "Europe", "Second Deputy Prime Minister and Minister of Labour", "第二副首相兼劳动大臣", 0, 0, "Yolanda Díaz en reunión.jpg"],
  ["maria-jesus-montero", "María Jesús Montero", "玛丽亚·赫苏斯·蒙特罗", "ES", "Spain", "西班牙", "Europe", "Secretary-General of the Spanish Socialist Workers' Party of Andalusia", "安达卢西亚社会党总书记", 0, 0, "Ministra María Jesús Montero 2023 (cropped).jpg"],
  ["jose-manuel-albares", "José Manuel Albares", "何塞·曼努埃尔·阿尔瓦雷斯", "ES", "Spain", "西班牙", "Europe", "Minister of Foreign Affairs", "西班牙外交大臣", 0, 0, "José Manuel Albares 2021 (cropped).jpg"],
  ["margarita-robles", "Margarita Robles", "玛加丽塔·罗夫莱斯", "ES", "Spain", "西班牙", "Europe", "Minister of Defence", "西班牙国防大臣", 0, 0, "Margarita Robles 2020 (cropped).jpg"],
  ["fernando-grande-marlaska", "Fernando Grande-Marlaska", "费尔南多·格兰德-马拉斯卡", "ES", "Spain", "西班牙", "Europe", "Minister of the Interior", "西班牙内政大臣", 0, 0, "Fernando Grande-Marlaska 2023 (cropped).jpg"],
  ["isabel-diaz-ayuso", "Isabel Díaz Ayuso", "伊莎贝尔·迪亚斯·阿尤索", "ES", "Spain", "西班牙", "Europe", "President of the Community of Madrid", "马德里自治区主席", 0, 0, "Isabel Díaz Ayuso en el séptimo aniversario de El Huffpost (cropped).jpg"],
  ["salvador-illa", "Salvador Illa", "萨尔瓦多·伊利亚", "ES", "Spain", "西班牙", "Europe", "President of the Government of Catalonia", "加泰罗尼亚政府主席", 0, 0, "Salvador Illa 2020 (portrait).jpg"],
  ["alberto-nunez-feijoo", "Alberto Núñez Feijóo", "阿尔韦托·努涅斯·费霍", "ES", "Spain", "西班牙", "Europe", "President of the People's Party", "人民党主席", 0, 0, "Alberto Núñez Feijóo 2025a (cropped).jpg"],
  ["santiago-abascal", "Santiago Abascal", "圣地亚哥·阿巴斯卡尔", "ES", "Spain", "西班牙", "Europe", "President of Vox", "呼声党主席", 0, 0, "Santiago Abascal debate electoral 2026 (cropped).jpg"],
  ["jaume-collboni", "Jaume Collboni", "海梅·科博尼", "ES", "Spain", "西班牙", "Europe", "Mayor of Barcelona", "巴塞罗那市市长", 0, 0, "Jaume Collboni - 2025 (cropped).jpg"],
  ["narendra-modi", "Narendra Modi", "纳伦德拉·莫迪", "IN", "India", "印度", "Asia", "Prime Minister of India", "印度总理", 71, 33, "The_official_portrait_of_Shri_Narendra_Modi,_the_Prime_Minister_of_the_Republic_of_India.jpg"],
  ["droupadi-murmu", "Droupadi Murmu", "德劳帕迪·穆尔穆", "IN", "India", "印度", "Asia", "President of India", "印度总统", 21, 8, "President_of_India_Droupadi_Murmu_official_portrait_(cropped).jpg"],
  ["luiz-inacio-lula-da-silva", "Luiz Inácio Lula da Silva", "路易斯·伊纳西奥·卢拉·达席尔瓦", "BR", "Brazil", "巴西", "South America", "President of Brazil", "巴西总统", 44, 39, "Foto_oficial_de_Luiz_Inácio_Lula_da_Silva_(mais_estreita).jpg"],
  ["claudia-sheinbaum", "Claudia Sheinbaum", "克劳迪娅·辛鲍姆", "MX", "Mexico", "墨西哥", "North America", "President of Mexico", "墨西哥总统", 38, 21, "Claudia_Sheinbaum_(2025)_(cropped).jpg"],
  ["mark-carney", "Mark Carney", "马克·卡尼", "CA", "Canada", "加拿大", "North America", "Prime Minister of Canada", "加拿大总理", 28, 18, "Mark_Carney_Argentina_v_Spain_19_July_2026-303_(3x4_close_up_cropped).jpg"],
  ["pierre-poilievre", "Pierre Poilievre", "博励治", "CA", "Canada", "加拿大", "North America", "Leader of the Opposition", "加拿大官方反对党领袖", 0, 0, "Pierre Poilievre in 2023 (edited).jpg"],
  ["dominic-leblanc", "Dominic LeBlanc", "多米尼克·勒布朗", "CA", "Canada", "加拿大", "North America", "President of the King's Privy Council and Minister of Internal Trade", "加拿大枢密院院长兼国内贸易部长", 0, 0, "Dominic LeBlanc 2023-03-06.jpg"],
  ["francois-philippe-champagne", "François-Philippe Champagne", "商鹏飞", "CA", "Canada", "加拿大", "North America", "Minister of Finance and National Revenue", "加拿大财政及国家税务部长", 0, 0, "François-Philippe Champagne - 2017 (32684778620) (cropped).jpg"],
  ["melanie-joly", "Mélanie Joly", "赵美兰", "CA", "Canada", "加拿大", "North America", "Minister of Industry", "加拿大工业部长", 0, 0, "Mélanie Joly - UNGA 2023 (53203204441) (cropped).jpg"],
  ["anita-anand", "Anita Anand", "阿南德", "CA", "Canada", "加拿大", "North America", "Minister of Foreign Affairs", "加拿大外交部长", 0, 0, "Anita Anand, December 2025 (P-068488 00-05) (cropped).jpg"],
  ["david-mcguinty", "David McGuinty", "大卫·麦坚蒂", "CA", "Canada", "加拿大", "North America", "Minister of National Defence", "加拿大国防部长", 0, 0, "David McGuinty 2025.jpg"],
  ["avi-lewis", "Avi Lewis", "艾维·路易斯", "CA", "Canada", "加拿大", "North America", "Leader of the New Democratic Party", "加拿大新民主党党魁", 0, 0, "Avi Lewis September 2025 Ottawa.jpg"],
  ["yves-francois-blanchet", "Yves-François Blanchet", "伊夫-弗朗索瓦·布朗谢", "CA", "Canada", "加拿大", "North America", "Leader of the Bloc Québécois", "魁北克集团党魁", 0, 0, "Yves-François Blanchet Entrevue no smile 2023 (cropped).png"],
  ["mike-morrice", "Mike Morrice", "Mike Morrice", "CA", "Canada", "加拿大", "North America", "Leader of the Green Party of Canada", "加拿大绿党党魁", 0, 0, "Mike Morrice.jpg"],
  ["doug-ford", "Doug Ford", "道格·福特", "CA", "Canada", "加拿大", "North America", "Premier of Ontario", "安大略省省长", 0, 0, "Doug Ford in Toronto June 2025 (edited).jpg"],
  ["danielle-smith", "Danielle Smith", "戴思敏", "CA", "Canada", "加拿大", "North America", "Premier of Alberta", "阿尔伯塔省省长", 0, 0, "Pete Hoekstra with Danielle Smith June 2025 (cropped(a)).jpg"],
  ["david-eby", "David Eby", "尹大卫", "CA", "Canada", "加拿大", "North America", "Premier of British Columbia", "不列颠哥伦比亚省省长", 0, 0, "David Eby - 2022 (52507022370) (cropped).png"],
  ["paul-st-pierre-plamondon", "Paul St-Pierre Plamondon", "保罗·圣皮耶·普拉蒙东", "CA", "Canada", "加拿大", "North America", "Premier of Quebec", "魁北克省省长", 0, 0, "Paul St-Pierre Plamondon.jpg"],
  ["scott-moe", "Scott Moe", "斯科特·莫", "CA", "Canada", "加拿大", "North America", "Premier of Saskatchewan", "萨斯喀彻温省省长", 0, 0, "Scott Moe at US EPA (cropped).jpg"],
  ["wab-kinew", "Wab Kinew", "瓦布·吉纽", "CA", "Canada", "加拿大", "North America", "Premier of Manitoba", "曼尼托巴省省长", 0, 0, "Wab Kinew in Sept 2024 (cropped).jpg"],
  ["anthony-albanese", "Anthony Albanese", "安东尼·阿尔巴尼斯", "AU", "Australia", "澳大利亚", "Oceania", "Prime Minister of Australia", "澳大利亚总理", 24, 19, "Anthony_Albanese_portrait_(re-crop).jpg"],
  ["christopher-luxon", "Christopher Luxon", "克里斯托弗·卢克森", "NZ", "New Zealand", "新西兰", "Oceania", "Prime Minister of New Zealand", "新西兰总理", 12, 14, "LUXON,_Christopher_-_Botany_(cropped).png"],
  ["sanae-takaichi", "Sanae Takaichi", "高市早苗", "JP", "Japan", "日本", "Asia", "Prime Minister of Japan", "日本首相", 29, 22, "Official_portrait_of_Sanae_Takaichi,_Prime_Minister_of_Japan_(HD).jpg"],
  ["naruhito", "Naruhito", "德仁", "JP", "Japan", "日本", "Asia", "Emperor of Japan", "日本天皇", 31, 6, "Emperor_Naruhito_20250611_(54582524056,_cropped).jpg"],
  ["minoru-kihara", "Minoru Kihara", "木原稔", "JP", "Japan", "日本", "Asia", "Chief Cabinet Secretary", "内阁官房长官", 0, 0, "Minoru Kihara 20230914 (cropped).jpg"],
  ["toshimitsu-motegi", "Toshimitsu Motegi", "茂木敏充", "JP", "Japan", "日本", "Asia", "Minister of Foreign Affairs", "外务大臣", 0, 0, "Toshimitsu Motegi 20140911.jpg"],
  ["shinjiro-koizumi", "Shinjirō Koizumi", "小泉进次郎", "JP", "Japan", "日本", "Asia", "Minister of Defense", "防卫大臣", 0, 0, "Shinjirō Koizumi Ministry of Defence portrait (cropped).jpg"],
  ["satsuki-katayama", "Satsuki Katayama", "片山皋月", "JP", "Japan", "日本", "Asia", "Minister of Finance", "财务大臣", 0, 0, "Satsuki Katayama, Minister of Finance.jpg"],
  ["hisayuki-fujii", "Hisayuki Fujii", "藤井比早之", "JP", "Japan", "日本", "Asia", "Minister for Internal Affairs and Communications", "总务大臣", 0, 0, "Hisayuki Fujii.jpg"],
  ["mitsunari-okamoto", "Mitsunari Okamoto", "冈本三成", "JP", "Japan", "日本", "Asia", "Chief Representative of Komeito", "公明党代表", 0, 0, "Mitsunari Okamoto on May 29, 2025 (cropped).jpg"],
  ["hirofumi-yoshimura", "Hirofumi Yoshimura", "吉村洋文", "JP", "Japan", "日本", "Asia", "Leader of the Japan Innovation Party", "日本维新会代表", 0, 0, "George Edward Glass and Hirofumi Yoshimura 20250523 (bright) (cropped 2).jpg"],
  ["yuichiro-tamaki", "Yuichiro Tamaki", "玉木雄一郎", "JP", "Japan", "日本", "Asia", "Leader of the Democratic Party For the People", "国民民主党代表", 0, 0, "Yuichiro Tamaki IMG 5649-1 20160903.jpg"],
  ["tomoko-tamura", "Tomoko Tamura", "田村智子", "JP", "Japan", "日本", "Asia", "Chairperson of the Japanese Communist Party", "日本共产党委员长", 0, 0, "Tomoko Tamura 2024-10-26(3).jpg"],
  ["mizuho-fukushima", "Mizuho Fukushima", "福岛瑞穗", "JP", "Japan", "日本", "Asia", "Leader of the Social Democratic Party", "社会民主党党首", 0, 0, "Mizuho Fukushima 2014.jpg"],
  ["taro-aso", "Tarō Asō", "麻生太郎", "JP", "Japan", "日本", "Asia", "Vice President of the Liberal Democratic Party", "自由民主党副总裁", 0, 0, "Tarō Asō 20170920 A.jpg"],
  ["yuriko-koike", "Yuriko Koike", "小池百合子", "JP", "Japan", "日本", "Asia", "Governor of Tokyo", "东京都知事", 0, 0, "Yuriko Koike official portrait.jpg"],
  ["hideaki-omura", "Hideaki Ōmura", "大村秀章", "JP", "Japan", "日本", "Asia", "Governor of Aichi Prefecture", "爱知县知事", 0, 0, "Hideaki Ōmura 20180607.jpg"],
  ["lee-jae-myung", "Lee Jae-myung", "李在明", "KR", "South Korea", "韩国", "Asia", "President of South Korea", "韩国总统", 34, 26, "President_Lee_Jae_Myung_20260306.jpg"],
  ["han-seong-sook", "Han Seong-sook", "韩圣淑", "KR", "South Korea", "韩国", "Asia", "Prime Minister of South Korea", "韩国总理", 0, 0, "Prime Minister Han Seong-sook 20260707.jpg"],
  ["cho-jeong-sik", "Cho Jeong-sik", "赵正湜", "KR", "South Korea", "韩国", "Asia", "Speaker of the National Assembly", "韩国国会议长", 0, 0, "Cho Jeong-sik 2018-11-22.jpg"],
  ["kim-min-seok", "Kim Min-seok", "金民锡", "KR", "South Korea", "韩国", "Asia", "Leader of the Democratic Party of Korea", "共同民主党党首", 0, 0, "Kim Min-seok 20250807.jpg"],
  ["jang-dong-hyuk", "Jang Dong-hyeok", "张东赫", "KR", "South Korea", "韩国", "Asia", "Leader of the People Power Party", "国民力量党党首", 0, 0, "Jang Dong-hyeok's Portrait (2026.5).png"],
  ["lee-hyoung-il", "Lee Hyoung-il", "李炯日", "KR", "South Korea", "韩国", "Asia", "Deputy Prime Minister and Minister of Economy and Finance", "副总理兼企划财政部长官", 0, 0, "Lee Hyoung-il's portrait (2026.10).jpg"],
  ["kang-shin-chul", "Kang Shin-chul", "姜申哲", "KR", "South Korea", "韩国", "Asia", "Minister of National Defense", "国防部长官", 0, 0, "Kang Shin-chul's Portrait (2026.9).png"],
  ["cho-hyun", "Cho Hyun", "赵显", "KR", "South Korea", "韩国", "Asia", "Minister of Foreign Affairs", "外交部长官", 0, 0, "Cho Hyun 2025 (cropped).jpg"],
  ["chung-dong-young", "Chung Dong-young", "郑东泳", "KR", "South Korea", "韩国", "Asia", "Minister of Unification", "统一部长官", 0, 0, "Chung Dong-young taking a commemorative photo at the National Assembly.jpg"],
  ["kim-young-hoon", "Kim Young-hoon", "金荣训", "KR", "South Korea", "韩国", "Asia", "Minister of Employment and Labor", "雇佣劳动部长官", 0, 0, "Kim Young-hoon.jpg"],
  ["kang-hoon-sik", "Kang Hoon-sik", "姜勋植", "KR", "South Korea", "韩国", "Asia", "Chief of Staff to the President", "总统秘书室长", 0, 0, "Kang Hoon-sik's Portrait (2025.7).png"],
  ["oh-se-hoon", "Oh Se-hoon", "吴世勋", "KR", "South Korea", "韩国", "Asia", "Mayor of Seoul", "首尔市市长", 0, 0, "Oh Se-Hoon.jpg"],
  ["chun-jae-soo", "Chun Jae-soo", "田载秀", "KR", "South Korea", "韩国", "Asia", "Mayor of Busan", "釜山市市长", 0, 0, "전재수 의원.jpg"],
  ["park-chan-dae", "Park Chan-dae", "朴赞大", "KR", "South Korea", "韩国", "Asia", "Mayor of Incheon", "仁川市市长", 0, 0, "Park Chan-dae's Portrait (2024).jpg"],
  ["choo-mi-ae", "Choo Mi-ae", "秋美爱", "KR", "South Korea", "韩国", "Asia", "Governor of Gyeonggi Province", "京畿道知事", 0, 0, "Choo Mi-ae's Portrait (2026.5).png"],
  ["choo-kyung-ho", "Choo Kyung-ho", "秋庆镐", "KR", "South Korea", "韩国", "Asia", "Mayor of Daegu", "大邱市市长", 0, 0, "추경호 부총리 예방 받아 001 (cropped).jpg"],
  ["prabowo-subianto", "Prabowo Subianto", "普拉博沃·苏比安托", "ID", "Indonesia", "印度尼西亚", "Asia", "President of Indonesia", "印度尼西亚总统", 27, 23, "Prabowo_Subianto_2024_official_portrait.jpg"],
  ["anwar-ibrahim", "Anwar Ibrahim", "安瓦尔·易卜拉欣", "MY", "Malaysia", "马来西亚", "Asia", "Prime Minister of Malaysia", "马来西亚总理", 21, 16, "Anwar_Ibrahim_in_June_2026.jpg"],
  ["lawrence-wong", "Lawrence Wong", "黄循财", "SG", "Singapore", "新加坡", "Asia", "Prime Minister of Singapore", "新加坡总理", 19, 9, "Prime_Minister_of_Singapore_Lawrence_Wong_250530-D-PM193-4275_(2025).jpg"],
  ["ferdinand-marcos-jr", "Ferdinand Marcos Jr.", "小费迪南德·马科斯", "PH", "Philippines", "菲律宾", "Asia", "President of the Philippines", "菲律宾总统", 17, 24, "Portrait_of_President_Ferdinand_R._Marcos,_Jr_(cropped2).jpg"],
  ["to-lam", "Tô Lâm", "苏林", "VN", "Vietnam", "越南", "Asia", "General Secretary of Vietnam", "越南共产党总书记", 15, 12, "Tô_Lâm_20260519_(cropped).jpg"],
  ["anutin-charnvirakul", "Anutin Charnvirakul", "阿努廷·查恩维拉库尔", "TH", "Thailand", "泰国", "Asia", "Prime Minister of Thailand", "泰国总理", 11, 13, "Anutin_Charnvirakul_September_2026_(cropped).jpg"],
  ["recep-tayyip-erdogan", "Recep Tayyip Erdoğan", "雷杰普·塔伊普·埃尔多安", "TR", "Turkey", "土耳其", "Asia", "President of Turkey", "土耳其总统", 36, 41, "Turkish_President_Recep_Tayyip_Erdoğan_in_January_2024_(cropped).jpg"],
  ["benjamin-netanyahu", "Benjamin Netanyahu", "本雅明·内塔尼亚胡", "IL", "Israel", "以色列", "Asia", "Leader of the Opposition", "以色列反对党领袖", 24, 47, "Benjamin_Netanyahu,_February_2023_(cropped)(b).jpg"],
  ["isaac-herzog", "Isaac Herzog", "伊萨克·赫尔佐格", "IL", "Israel", "以色列", "Asia", "President of Israel", "以色列总统", 14, 11, "Isaac_Herzog,_July_2021_(D1233-049).JPG"],
  ["mohammed-bin-salman", "Mohammed bin Salman", "穆罕默德·本·萨勒曼", "SA", "Saudi Arabia", "沙特阿拉伯", "Asia", "Crown Prince of Saudi Arabia", "沙特阿拉伯王储", 28, 25, "الصورة_الرسمية_للأمير_محمد_بن_سلمان_بن_عبدالعزيز_آل_سعود_(مقصوصة).jpg"],
  ["mohamed-bin-zayed", "Mohamed bin Zayed", "穆罕默德·本·扎耶德", "AE", "United Arab Emirates", "阿联酋", "Asia", "President of the UAE", "阿联酋总统", 19, 12, "Mohamed_bin_Zayed_Al_Nahyan_-_2024_(cropped).jpg"],
  ["abdel-fattah-el-sisi", "Abdel Fattah el-Sisi", "阿卜杜勒-法塔赫·塞西", "EG", "Egypt", "埃及", "Africa", "President of Egypt", "埃及总统", 16, 22, "AbdelFattah_Elsisi_(cropped).jpg"],
  ["cyril-ramaphosa", "Cyril Ramaphosa", "西里尔·拉马福萨", "ZA", "South Africa", "南非", "Africa", "President of South Africa", "南非总统", 21, 19],
  ["bola-tinubu", "Bola Tinubu", "博拉·蒂努布", "NG", "Nigeria", "尼日利亚", "Africa", "President of Nigeria", "尼日利亚总统", 13, 21, "Bola_Tinubu_portrait.jpg"],
  ["william-ruto", "William Ruto", "威廉·鲁托", "KE", "Kenya", "肯尼亚", "Africa", "President of Kenya", "肯尼亚总统", 12, 18, "President_Ruto_Potrait_2022_(cropped).jpg"],
  ["javier-milei", "Javier Milei", "哈维尔·米莱", "AR", "Argentina", "阿根廷", "South America", "President of Argentina", "阿根廷总统", 26, 24, "Javier_Milei_in_pull-aside_meeting_at_the_United_Nations_Headquarters_(3x4_cropped).jpg"],
  ["gabriel-boric", "Gabriel Boric", "加夫列尔·博里奇", "CL", "Chile", "智利", "South America", "President of Chile", "智利总统", 18, 19, "Retrato_Oficial_Presidente_Boric_Font.jpg"],
  ["gustavo-petro", "Gustavo Petro", "古斯塔沃·佩特罗", "CO", "Colombia", "哥伦比亚", "South America", "President of Colombia", "哥伦比亚总统", 15, 23, "Foto_Oficial_Presidente_Gustavo_Petro_(3x4_cropped).jpg"],
  ["dina-boluarte", "Dina Boluarte", "迪娜·博卢阿特", "PE", "Peru", "秘鲁", "South America", "President of Peru", "秘鲁总统", 7, 19, "Dina_Boluarte_2024.jpg"],
  ["daniel-noboa", "Daniel Noboa", "丹尼尔·诺沃亚", "EC", "Ecuador", "厄瓜多尔", "South America", "President of Ecuador", "厄瓜多尔总统", 12, 11, "Noboa_en_24_mayo_de_2026.jpg"],
];

export const LEADERS_PART1 = build([...US, ...CN, ...WORLD1]);

// ---- Europe ----
const EUROPE: Row[] = [
  ["ursula-von-der-leyen", "Ursula von der Leyen", "乌尔苏拉·冯德莱恩", "EU", "European Union", "欧盟", "Regional", "President of the European Commission", "欧盟委员会主席", 26, 24, "Ursula_von_der_Leyen_2024.jpg"],
  ["antonio-costa", "António Costa", "安东尼奥·科斯塔", "EU", "European Union", "欧盟", "Regional", "President of the European Council", "欧洲理事会主席", 14, 11, "Antonio_Costa_Portrait_2024_(cropped).jpg"],
  ["roberta-metsola", "Roberta Metsola", "罗伯塔·梅措拉", "EU", "European Union", "欧盟", "Regional", "President of the European Parliament", "欧洲议会议长", 12, 9],
  ["karol-nawrocki", "Karol Nawrocki", "卡罗尔·纳夫罗茨基", "PL", "Poland", "波兰", "Europe", "President of Poland", "波兰总统", 15, 16],
  ["donald-tusk", "Donald Tusk", "唐纳德·图斯克", "PL", "Poland", "波兰", "Europe", "Prime Minister of Poland", "波兰总理", 19, 18, "Donald_Tusk_2025_(2).jpg"],
  ["wladyslaw-kosiniak-kamysz", "Władysław Kosiniak-Kamysz", "瓦迪斯瓦夫·科西尼亚克-卡梅什", "PL", "Poland", "波兰", "Europe", "Deputy Prime Minister and Minister of National Defence", "副总理兼国防部长", 0, 0, "Władysław Kosiniak-Kamysz 2025 (cropped).jpg"],
  ["andrzej-domanski", "Andrzej Domański", "安杰伊·多曼斯基", "PL", "Poland", "波兰", "Europe", "Minister of Finance", "波兰财政部长", 0, 0, "Andrzej Domański.jpg"],
  ["wlodzimierz-czarzasty", "Włodzimierz Czarzasty", "沃齐米日·恰扎斯蒂", "PL", "Poland", "波兰", "Europe", "Marshal of the Sejm", "众议院议长", 0, 0, "Czarzasty 2024 (cropped1).jpg"],
  ["malgorzata-kidawa-blonska", "Małgorzata Kidawa-Błońska", "马乌戈热塔·基达瓦-布翁斯卡", "PL", "Poland", "波兰", "Europe", "Marshal of the Senate", "参议院议长", 0, 0, "Kidawa-Błońska 30 November 2019 03.jpg"],
  ["viktor-orban", "Viktor Orbán", "维克托·欧尔班", "HU", "Hungary", "匈牙利", "Europe", "President of Fidesz", "青民盟主席", 21, 23, "Viktor_Orbán_8_de_Febrero_(3x4_cropped).jpg"],
  ["anita-orban", "Anita Orbán", "奥尔班·安妮塔", "HU", "Hungary", "匈牙利", "Europe", "Deputy Prime Minister and Minister of Foreign Affairs", "副总理兼外交部长", 0, 0, "Anita Orbán.jpg"],
  ["mihaly-varga", "Mihály Varga", "沃尔高·米哈伊", "HU", "Hungary", "匈牙利", "Europe", "Governor of the Hungarian National Bank", "匈牙利国家银行行长", 0, 0, "Varga Mihály cropped.jpg"],
  ["gergely-karacsony", "Gergely Karácsony", "考拉乔尼·盖尔盖伊", "HU", "Hungary", "匈牙利", "Europe", "Mayor of Budapest", "布达佩斯市市长", 0, 0, "Várhelyi Karácsony 2024 (cropped).jpg"],
  ["dick-schoof", "Dick Schoof", "迪克·斯霍夫", "NL", "Netherlands", "荷兰", "Europe", "Prime Minister of the Netherlands", "荷兰首相", 11, 13, "Dick_Schoof_in_2025.jpg"],
  ["willem-alexander", "Willem-Alexander", "威廉-亚历山大", "NL", "Netherlands", "荷兰", "Europe", "King of the Netherlands", "荷兰国王", 16, 7, "King_Willem-Alexander_2025.jpg"],
  ["rob-jetten", "Rob Jetten", "罗布·耶滕", "NL", "Netherlands", "荷兰", "Europe", "Prime Minister of the Netherlands", "荷兰首相", 0, 0, "Rob Jetten, March 2026 - 02.jpg"],
  ["dilan-yesilgoz", "Dilan Yeşilgöz", "迪兰·耶希尔格兹-泽赫里乌斯", "NL", "Netherlands", "荷兰", "Europe", "Deputy Prime Minister and Minister of Defence", "副首相兼国防大臣", 0, 0, "Dilan Yeşilgöz-Zegerius, February 2026.webp"],
  ["geert-wilders", "Geert Wilders", "基尔特·威尔德斯", "NL", "Netherlands", "荷兰", "Europe", "Leader of the Party for Freedom", "自由党党首", 0, 0, "Cumbre de Madrid 8 de Febrero - 54314677909.jpg"],
  ["henri-bontenbal", "Henri Bontenbal", "亨利·邦滕巴尔", "NL", "Netherlands", "荷兰", "Europe", "Leader of the Christian Democratic Appeal", "基督教民主呼吁党党首", 0, 0, "Henri Bontenbal - AD 010-Verkiezingsdebat 2023.jpg"],
  ["femke-halsema", "Femke Halsema", "费姆克·哈尔瑟马", "NL", "Netherlands", "荷兰", "Europe", "Mayor of Amsterdam", "阿姆斯特丹市市长", 0, 0, "Femke Halsema 2.jpg"],
  ["carola-schouten", "Carola Schouten", "卡萝拉·斯豪滕", "NL", "Netherlands", "荷兰", "Europe", "Mayor of Rotterdam", "鹿特丹市市长", 0, 0, "Carola Schouten B (2026).png"],
  ["ulf-kristersson", "Ulf Kristersson", "乌尔夫·克里斯特松", "SE", "Sweden", "瑞典", "Europe", "Prime Minister of Sweden", "瑞典首相", 10, 12, "Ulf_Kristersson_June_2025_(cropped2).jpg"],
  ["maria-malmer-stenergard", "Maria Malmer Stenergard", "玛丽亚·马尔默·斯特纳加德", "SE", "Sweden", "瑞典", "Europe", "Minister for Foreign Affairs", "瑞典外交大臣", 0, 0, "Maria Malmer Stenergard 2025 (cropped).jpg"],
  ["pal-jonson", "Pål Jonson", "帕尔·琼森", "SE", "Sweden", "瑞典", "Europe", "Minister for Defence", "瑞典国防大臣", 0, 0, "Pål Jonson 2025 (cropped).jpg"],
  ["elisabeth-svantesson", "Elisabeth Svantesson", "伊丽莎白·斯万特松", "SE", "Sweden", "瑞典", "Europe", "Minister for Finance", "瑞典财政大臣", 0, 0, "Elisabeth Svantesson.jpg"],
  ["ebba-busch", "Ebba Busch", "埃巴·布希·托尔", "SE", "Sweden", "瑞典", "Europe", "Deputy Prime Minister and Minister for Energy and Business", "副首相兼能源与商业大臣", 0, 0, "Ebba Busch - Into the Woods - November 24, 2022 (52520720684) (cropped).jpg"],
  ["magdalena-andersson", "Magdalena Andersson", "玛格达莱娜·安德松", "SE", "Sweden", "瑞典", "Europe", "Leader of the Social Democrats", "社会民主党党首", 0, 0, "Budgetpropositionen för 2022 (1 av 8) (cropped) (1).jpg"],
  ["jimmie-akesson", "Jimmie Åkesson", "伊米·奥克松", "SE", "Sweden", "瑞典", "Europe", "Leader of the Sweden Democrats", "瑞典民主党党首", 0, 0, "Almedalen 7 July 2016 68 (27907007150) (cropped).jpg"],
  ["nooshi-dadgostar", "Nooshi Dadgostar", "努希·达德戈斯塔尔", "SE", "Sweden", "瑞典", "Europe", "Leader of the Left Party", "左翼党党首", 0, 0, "Nooshi Dadgostar - 42794852001 (cropped).jpg"],
  ["andreas-norlen", "Andreas Norlén", "安德烈亚斯·诺伦", "SE", "Sweden", "瑞典", "Europe", "Speaker of the Riksdag", "瑞典议会议长", 0, 0, "20240612 Estocolmo Visita al Parlamento Sueco-Juan Diego Cano06616 (cropped).jpg"],
  ["jonas-gahr-store", "Jonas Gahr Støre", "约纳斯·加尔·斯特勒", "NO", "Norway", "挪威", "Europe", "Prime Minister of Norway", "挪威首相", 13, 10, "Jonas_Gahr_Støre_under_åpningen_av_det_nye_regjeringskvartalet_130426_(cropped).jpg"],
  ["espen-barth-eide", "Espen Barth Eide", "埃斯彭·巴尔斯·艾德", "NO", "Norway", "挪威", "Europe", "Minister of Foreign Affairs", "挪威外交大臣", 0, 0, "Espen Barth Eide in Washington, D.C. 2024.jpg"],
  ["sylvi-listhaug", "Sylvi Listhaug", "西尔维·利斯陶格", "NO", "Norway", "挪威", "Europe", "Leader of the Progress Party", "进步党党首", 0, 0, "Sylvi Listhaug - 2014-02-13 at 18-49-18.jpg"],
  ["trygve-slagsvold-vedum", "Trygve Slagsvold Vedum", "特里格韦·斯拉格斯沃尔德·维德姆", "NO", "Norway", "挪威", "Europe", "Leader of the Centre Party", "中间党党首", 0, 0, "Trygve S Vedum kandidater Sp, stortingsvalget 2013.jpg"],
  ["ine-eriksen-soreide", "Ine Eriksen Søreide", "伊纳·埃里克森·索雷德", "NO", "Norway", "挪威", "Europe", "Leader of the Conservative Party", "保守党党首", 0, 0, "Ine Eriksen Søreide, 2020 (cropped).jpg"],
  ["mette-frederiksen", "Mette Frederiksen", "梅特·弗雷德里克森", "DK", "Denmark", "丹麦", "Europe", "Prime Minister of Denmark", "丹麦首相", 14, 11, "Mette_Frederiksen_by_Christian_Ursilva_(2026).jpg"],
  ["lars-lokke-rasmussen", "Lars Løkke Rasmussen", "拉尔斯·勒克·拉斯穆森", "DK", "Denmark", "丹麦", "Europe", "Minister of Foreign Affairs", "丹麦外交大臣", 0, 0, "Lars Løkke Rasmussen by Christian Ursilva (2025).jpg"],
  ["troels-lund-poulsen", "Troels Lund Poulsen", "特勒尔斯·伦·波尔森", "DK", "Denmark", "丹麦", "Europe", "Minister of Defence", "丹麦国防大臣", 0, 0, "Troels Lund Poulsen in DR Byen by Christain Ursilva.jpg"],
  ["alex-vanopslagh", "Alex Vanopslagh", "亚历克斯·范诺斯拉格", "DK", "Denmark", "丹麦", "Europe", "Leader of the Liberal Alliance", "自由联盟党首", 0, 0, "Alex Vanopslagh by Christian Ursilva (2026).jpg"],
  ["alexander-stubb", "Alexander Stubb", "亚历山大·斯图布", "FI", "Finland", "芬兰", "Europe", "President of Finland", "芬兰总统", 12, 8, "Finnish_President_Alexander_Stubb_arrives_to_the_South_Portico_of_the_White_House_for_a_meeting_with_President_Donald_Trump_(54732037329)_(cropped_2).jpg"],
  ["petteri-orpo", "Petteri Orpo", "彼得里·奥尔波", "FI", "Finland", "芬兰", "Europe", "Prime Minister of Finland", "芬兰总理", 9, 10, "Petteri-Orpo-01_(cropped).jpg"],
  ["elina-valtonen", "Elina Valtonen", "埃利娜·瓦尔托宁", "FI", "Finland", "芬兰", "Europe", "Minister for Foreign Affairs", "芬兰外交大臣", 0, 0, "Elina Valtonen 2025 (cropped).jpg"],
  ["antti-hakkanen", "Antti Häkkänen", "安蒂·海凯宁", "FI", "Finland", "芬兰", "Europe", "Minister of Defence", "芬兰国防大臣", 0, 0, "Antti-Häkkänen-01 (cropped).jpg"],
  ["riikka-purra", "Riikka Purra", "丽卡·普拉", "FI", "Finland", "芬兰", "Europe", "Deputy Prime Minister and Minister of Finance", "副总理兼财政部长", 0, 0, "Riikka Purra 20220702 (cropped).jpg"],
  ["christian-stocker", "Christian Stocker", "克里斯蒂安·施托克", "AT", "Austria", "奥地利", "Europe", "Chancellor of Austria", "奥地利总理", 7, 9, "Christian_Stocker.jpg"],
  ["alexander-van-der-bellen", "Alexander Van der Bellen", "亚历山大·范德贝伦", "AT", "Austria", "奥地利", "Europe", "President of Austria", "奥地利总统", 13, 6, "Am_23._September_2025_nahm_Außenministerin_Beate_Meinl-Reisinger_gemeinsam_mit_Bundespräsident_Alexander_Van_der_Bellen_(M)_und_Bundeskanzler_Christian_Stocker_(L)_(54813003241)_(cropped).jpg"],
  ["beate-meinl-reisinger", "Beate Meinl-Reisinger", "贝亚特·迈因尔-赖辛格", "AT", "Austria", "奥地利", "Europe", "Minister for Foreign Affairs", "奥地利外交部长", 0, 0, "Beate Meinl-Reisinger 01 (cropped).jpg"],
  ["herbert-kickl", "Herbert Kickl", "赫尔伯特·基克尔", "AT", "Austria", "奥地利", "Europe", "Leader of the Freedom Party of Austria", "自由党党首", 0, 0, "Herbert Kickl - Pressekonferenz am 1. Sep. 2020.JPG"],
  ["karin-keller-sutter", "Karin Keller-Sutter", "卡琳·凯勒-祖特尔", "CH", "Switzerland", "瑞士", "Europe", "President of Switzerland", "瑞士总统", 11, 7, "Karin_Keller-Sutter_(2026)_(cropped).jpg"],
  ["guy-parmelin", "Guy Parmelin", "盖伊·帕尔莫兰", "CH", "Switzerland", "瑞士", "Europe", "President of Switzerland", "瑞士总统", 0, 0, "Guy Parmelin (2023).jpg"],
  ["ignazio-cassis", "Ignazio Cassis", "伊尼亚齐奥·卡西斯", "CH", "Switzerland", "瑞士", "Europe", "Federal Councillor and Minister of Foreign Affairs", "联邦委员兼外交部长", 0, 0, "Ignazio Cassis (2023).jpg"],
  ["martin-pfister", "Martin Pfister", "马丁·普菲斯特", "CH", "Switzerland", "瑞士", "Europe", "Federal Councillor and Minister of Defence", "联邦委员兼国防部长", 0, 0, "Martin Pfister (2025) (cropped).jpg"],
  ["bart-de-wever", "Bart De Wever", "巴尔特·德韦弗", "BE", "Belgium", "比利时", "Europe", "Prime Minister of Belgium", "比利时首相", 9, 10, "Bart_De_Wever,_2025.06.26_(02).jpg"],
  ["maxime-prevot", "Maxime Prévot", "马克西姆·普雷沃", "BE", "Belgium", "比利时", "Europe", "Deputy Prime Minister and Minister of Foreign Affairs", "副总理兼外交部长", 0, 0, "Maxime Prévot.jpg"],
  ["philippe-close", "Philippe Close", "菲利普·克洛斯", "BE", "Belgium", "比利时", "Europe", "Mayor of Brussels", "布鲁塞尔市市长", 0, 0, "Participation of Margaritis Schinas, Vice-President of the European Commission, to the College of Europe alumni event (P-058917 00-09).jpg"],
  ["luc-frieden", "Luc Frieden", "吕克·弗里登", "LU", "Luxembourg", "卢森堡", "Europe", "Prime Minister of Luxembourg", "卢森堡首相", 7, 5],
  ["xavier-bettel", "Xavier Bettel", "格扎维埃·贝泰尔", "LU", "Luxembourg", "卢森堡", "Europe", "Deputy Prime Minister and Minister of Foreign Affairs", "副总理兼外交部长", 0, 0, "Obisk predsednika vlade Luksemburga - 22. 2. 2023 (52704746470) (cropped).jpg"],
  ["yuriko-backes", "Yuriko Backes", "尤里科·巴克斯", "LU", "Luxembourg", "卢森堡", "Europe", "Minister of Defence", "卢森堡国防大臣", 0, 0, "Yuriko Backes 09-2022.jpg"],
  ["gilles-roth", "Gilles Roth", "吉勒·罗特", "LU", "Luxembourg", "卢森堡", "Europe", "Minister of Finance", "卢森堡财政部长", 0, 0, "Deutschsprachige Finanzminister verabschieden Bodensee Erklärung (53920444426) cropped to Gilles ROTH.jpg"],
  ["micheal-martin", "Micheál Martin", "米歇尔·马丁", "IE", "Ireland", "爱尔兰", "Europe", "Taoiseach of Ireland", "爱尔兰总理", 11, 9, "Official_Photograph_of_Taoiseach_Micheál_Martin_(cropped).jpg"],
  ["simon-harris", "Simon Harris", "西蒙·哈里斯", "IE", "Ireland", "爱尔兰", "Europe", "Tánaiste and Minister for Finance", "副总理兼财政部长", 0, 0, "Simon Harris (official portrait) 2020.jpg"],
  ["mary-lou-mcdonald", "Mary Lou McDonald", "玛丽·卢·麦克唐纳", "IE", "Ireland", "爱尔兰", "Europe", "President of Sinn Féin", "新芬党主席", 0, 0, "Mary Lou McDonald in March 2026.jpg"],
  ["kyriakos-mitsotakis", "Kyriakos Mitsotakis", "基里亚科斯·米佐塔基斯", "GR", "Greece", "希腊", "Europe", "Prime Minister of Greece", "希腊总理", 12, 14, "Kyriakos_Mitsotakis_2026.jpg"],
  ["george-gerapetritis", "Giorgos Gerapetritis", "乔治·耶拉彼得里蒂斯", "GR", "Greece", "希腊", "Europe", "Minister of Foreign Affairs", "希腊外交部长", 0, 0, "Israeli Foreign Minister Eli Cohen visit to Greece, July 2023 01 (cropped).jpg"],
  ["nikos-dendias", "Nikos Dendias", "尼科斯·登迪亚斯", "GR", "Greece", "希腊", "Europe", "Minister of National Defence", "希腊国防部长", 0, 0, "Nikolaos Dendias - Europa-Forum Wachau.JPG"],
  ["kyriakos-pierrakakis", "Kyriakos Pierrakakis", "基里亚科斯·皮埃拉卡基斯", "GR", "Greece", "希腊", "Europe", "Minister of National Economy and Finance", "国家经济与财政部长", 0, 0, "Kyriakos PIERRAKAKIS.jpg"],
  ["nikos-androulakis", "Nikos Androulakis", "尼科斯·安德鲁拉基斯", "GR", "Greece", "希腊", "Europe", "President of PASOK", "泛希腊社会主义运动主席", 0, 0, "Nikos Androulakis PASOK.jpg"],
  ["luis-montenegro", "Luís Montenegro", "路易斯·蒙特内格罗", "PT", "Portugal", "葡萄牙", "Europe", "Prime Minister of Portugal", "葡萄牙总理", 9, 11, "Luís_Montenegro,_2025.06.26_(01)_(cropped).jpg"],
  ["marcelo-rebelo-de-sousa", "Marcelo Rebelo de Sousa", "马塞洛·雷贝洛·德索萨", "PT", "Portugal", "葡萄牙", "Europe", "President of Portugal", "葡萄牙总统", 12, 8, "Marcelo_Rebelo_de_Sousa_(Web_Summit).jpg"],
  ["paulo-rangel", "Paulo Rangel", "保罗·兰热尔", "PT", "Portugal", "葡萄牙", "Europe", "Minister of Foreign Affairs", "葡萄牙外交部长", 0, 0, "EPP Congress Bucharest - Day 1 IMG 9432 (53571721361) (cropped).jpg"],
  ["nuno-melo", "Nuno Melo", "努诺·梅洛", "PT", "Portugal", "葡萄牙", "Europe", "Minister of National Defence", "葡萄牙国防部长", 0, 0, "Nuno Melo MEP, Strasbourg - Diliff.jpg"],
  ["andre-ventura", "André Ventura", "安德烈·文图拉", "PT", "Portugal", "葡萄牙", "Europe", "Leader of Chega", "够了党党首", 0, 0, "Cumbre de Madrid 8 de Febrero - 54314872935 (cropped).jpg"],
  ["carlos-moedas", "Carlos Moedas", "卡洛斯·莫埃达斯", "PT", "Portugal", "葡萄牙", "Europe", "Mayor of Lisbon", "里斯本市市长", 0, 0, "Carlos Moedas Web Summit 2021 - Opening night.jpg"],
  ["petr-pavel", "Petr Pavel", "彼得·帕维尔", "CZ", "Czech Republic", "捷克", "Europe", "President of Czechia", "捷克总统", 13, 9, "Petr_Pavel.jpg"],
  ["andrej-babis", "Andrej Babiš", "安德烈·巴比什", "CZ", "Czech Republic", "捷克", "Europe", "Prime Minister of Czechia", "捷克总理", 0, 0, "Andrej Babiš 2025 (cropped).jpg"],
  ["petr-macinka", "Petr Macinka", "彼得·马钦卡", "CZ", "Czech Republic", "捷克", "Europe", "Deputy Prime Minister and Minister of Foreign Affairs", "副总理兼外交部长", 0, 0, "Petr Macinka 2026-02-14.jpg"],
  ["tomio-okamura", "Tomio Okamura", "冈村富夫", "CZ", "Czech Republic", "捷克", "Europe", "President of the Chamber of Deputies", "众议院议长", 0, 0, "Tomio Okamura 2025 portrait crop wide.jpg"],
  ["milos-vystrcil", "Miloš Vystrčil", "米洛什·维斯特里奇", "CZ", "Czech Republic", "捷克", "Europe", "President of the Senate", "捷克参议院议长", 0, 0, "Miloš Vystrčil (2021) II.jpg"],
  ["peter-pellegrini", "Peter Pellegrini", "彼得·佩莱格里尼", "SK", "Slovakia", "斯洛伐克", "Europe", "President of Slovakia", "斯洛伐克总统", 8, 10, "Peter_Pellegrini,_2024_(cropped).jpg"],
  ["robert-fico", "Robert Fico", "罗贝尔特·菲佐", "SK", "Slovakia", "斯洛伐克", "Europe", "Prime Minister of Slovakia", "斯洛伐克总理", 9, 14, "Robert_Fico_in_2026.02.11_(P-068857-00-12)_(cropped).jpg"],
  ["juraj-blanar", "Juraj Blanár", "尤拉伊·布拉纳尔", "SK", "Slovakia", "斯洛伐克", "Europe", "Minister of Foreign Affairs", "斯洛伐克外交部长", 0, 0, "Juraj Blanár, 2023.jpg"],
  ["robert-kalinak", "Robert Kaliňák", "罗伯特·卡利尼亚克", "SK", "Slovakia", "斯洛伐克", "Europe", "Deputy Prime Minister and Minister of Defence", "副总理兼国防部长", 0, 0, "Robert Kalinak, 2023 (cropped).jpg"],
  ["ladislav-kamenicky", "Ladislav Kamenický", "拉吉斯拉夫·卡梅尼茨基", "SK", "Slovakia", "斯洛伐克", "Europe", "Minister of Finance", "斯洛伐克财政部长", 0, 0, "Ladislav Kamenicky, 2024.jpg"],
  ["matus-sutaj-estok", "Matúš Šutaj Eštok", "马图什·舒泰·埃什托克", "SK", "Slovakia", "斯洛伐克", "Europe", "Minister of the Interior", "斯洛伐克内政部长", 0, 0, "Matúš ŠUTAJ EŠTOK JHA 5dec2023.jpg"],
  ["michal-simecka", "Michal Šimečka", "迈克尔·塞姆卡", "SK", "Slovakia", "斯洛伐克", "Europe", "Leader of Progressive Slovakia", "进步斯洛伐克党主席", 0, 0, "Michal Šimečka pri predstavovaní volebného programu (cropped).jpg"],
  ["nikusor-dan", "Nicușor Dan", "尼库绍尔·丹", "RO", "Romania", "罗马尼亚", "Europe", "President of Romania", "罗马尼亚总统", 11, 9, "Nicusor_Dan_in_2026.jpg"],
  ["luca-niculescu", "Luca Niculescu", "卢卡·尼古列斯库", "RO", "Romania", "罗马尼亚", "Europe", "Prime Minister of Romania", "罗马尼亚总理", 0, 0, "First press conference of PM Luca Niculescu (cropped).jpg"],
  ["ilie-bolojan", "Ilie Bolojan", "伊利耶·博洛让", "RO", "Romania", "罗马尼亚", "Europe", "Leader of the National Liberal Party", "国家自由党主席", 0, 0, "Ilie Bolojan (16 April 2026) (cropped).jpg"],
  ["george-simion", "George Simion", "乔治·西蒙", "RO", "Romania", "罗马尼亚", "Europe", "Chairman of the Alliance for the Union of Romanians", "罗马尼亚人团结联盟主席", 0, 0, "Portret George Simion (7) (decupat).jpg"],
  ["aleksandar-vucic", "Aleksandar Vučić", "亚历山大·武契奇", "RS", "Serbia", "塞尔维亚", "Europe", "President of Serbia", "塞尔维亚总统", 12, 16, "Aleksandar_Vučić_2025_(cropped).jpg"],
  ["duro-macut", "Đuro Macut", "久罗·马楚特", "RS", "Serbia", "塞尔维亚", "Europe", "Prime Minister of Serbia", "塞尔维亚总理", 0, 0, "Đuro Macut in 2025 (cropped).jpg"],
  ["marko-duric", "Marko Đurić", "马尔科·久里奇", "RS", "Serbia", "塞尔维亚", "Europe", "Minister of Foreign Affairs", "塞尔维亚外交部长", 0, 0, "Marko Djuric 2014-mc.rs (cropped).jpg"],
  ["bratislav-gasic", "Bratislav Gašić", "布拉迪斯拉夫·加西奇", "RS", "Serbia", "塞尔维亚", "Europe", "Minister of Defence", "塞尔维亚国防部长", 0, 0, "Ministar Bratislav Gasic (cropped).jpg"],
  ["sinisa-mali", "Siniša Mali", "锡尼萨·马里", "RS", "Serbia", "塞尔维亚", "Europe", "First Deputy Prime Minister and Minister of Finance", "第一副总理兼财政部长", 0, 0, "Siniša Mali.jpg"],
  ["aleksandar-sapic", "Aleksandar Šapić", "亚历山大·萨皮奇", "RS", "Serbia", "塞尔维亚", "Europe", "Mayor of Belgrade", "贝尔格莱德市市长", 0, 0, "Aleksandar Šapić 2024.jpg"],
  ["edirama", "Edi Rama", "埃迪·拉马", "AL", "Albania", "阿尔巴尼亚", "Europe", "Prime Minister of Albania", "阿尔巴尼亚总理", 10, 9, "Edi_Rama_2026_(cropped).jpg"],
  ["zoran-milanovic", "Zoran Milanović", "佐兰·米拉诺维奇", "HR", "Croatia", "克罗地亚", "Europe", "President of Croatia", "克罗地亚总统", 9, 10, "Službena_fotografija_predsjednika_Republike_Hrvatske_Zorana_Milanovića_(cropped).jpg"],
  ["andrej-plenkovic", "Andrej Plenković", "安德烈·普连科维奇", "HR", "Croatia", "克罗地亚", "Europe", "Prime Minister of Croatia", "克罗地亚总理", 8, 11, "Andrej_Plenković.jpg"],
  ["gordan-grlic-radman", "Gordan Grlić-Radman", "戈尔丹·格尔利奇-拉德曼", "HR", "Croatia", "克罗地亚", "Europe", "Minister of Foreign and European Affairs", "克罗地亚外交部长", 0, 0, "Gordan Grlić-Radman (cropped2).jpg"],
  ["ivan-anusic", "Ivan Anušić", "伊万·阿努希奇", "HR", "Croatia", "克罗地亚", "Europe", "Deputy Prime Minister and Minister of Defence", "副总理兼国防部长", 0, 0, "Ivan Anušić.jpg"],
  ["milorad-dodik", "Milorad Dodik", "米洛拉德·多迪克", "BA", "Bosnia and Herzegovina", "波斯尼亚和黑塞哥维那", "Europe", "President of the Alliance of Independent Social Democrats", "独立社会民主联盟主席", 5, 12, "Milorad_Dodik_2026_(cropped).jpg"],
  ["borjana-kristo", "Borjana Krišto", "博里亚娜·克里什托", "BA", "Bosnia and Herzegovina", "波斯尼亚和黑塞哥维那", "Europe", "Chairwoman of the Council of Ministers", "部长会议主席", 0, 0, "Borjana Krišto (2025-06-11).jpg"],
  ["elmedin-konakovic", "Elmedin Konaković", "埃尔梅丁·科纳科维奇", "BA", "Bosnia and Herzegovina", "波斯尼亚和黑塞哥维那", "Europe", "Minister of Foreign Affairs", "波黑外交部长", 0, 0, "Elmedin Konaković (P-067807-00-24).jpg"],
  ["zukan-helez", "Zukan Helez", "祖坎·海莱兹", "BA", "Bosnia and Herzegovina", "波斯尼亚和黑塞哥维那", "Europe", "Minister of Defence", "波黑国防部长", 0, 0, "Zukan Helez 2025 (cropped).jpg"],
  ["albin-kurti", "Albin Kurti", "阿尔宾·库尔蒂", "XK", "Kosovo", "科索沃", "Europe", "Prime Minister of Kosovo", "科索沃总理", 8, 9, "Albin_Kurti_2026_(cropped).jpg"],
  ["vjosa-osmani", "Vjosa Osmani", "维约萨·奥斯马尼", "XK", "Kosovo", "科索沃", "Europe", "President of Kosovo", "科索沃总统", 9, 7, "Vjosa_Osmani_portrait_(3x4_cropped).jpg"],
  ["donika-gervalla-schwarz", "Donika Gërvalla-Schwarz", "唐妮卡·格瓦拉-施瓦茨", "XK", "Kosovo", "科索沃", "Europe", "Minister of Foreign Affairs", "科索沃外交部长", 0, 0, "DonikaGërvallaSchwarz (cropped).jpg"],
  ["maia-sandu", "Maia Sandu", "玛雅·桑杜", "MD", "Moldova", "摩尔多瓦", "Europe", "President of Moldova", "摩尔多瓦总统", 12, 10, "Maia_Sandu,_September_2025_(cropped).jpg"],
  ["mihai-popsoi", "Mihai Popșoi", "米哈伊尔·波普绍伊", "MD", "Moldova", "摩尔多瓦", "Europe", "Deputy Prime Minister and Minister of Foreign Affairs", "副总理兼外交部长", 0, 0, "Mihail POPȘOI, Fracțiunea parlamentară „Partidul Acțiune și Solidaritate”.jpg"],
  ["anatolie-nosatii", "Anatolie Nosatîi", "阿纳托利·诺萨", "MD", "Moldova", "摩尔多瓦", "Europe", "Minister of Defence", "摩尔多瓦国防部长", 0, 0, "Anatolie Nosatîi - Europa-Forum Wachau.JPG"],
  ["mikheil-kavelashvili", "Mikheil Kavelashvili", "米哈伊尔·卡韦拉什维利", "GE", "Georgia", "格鲁吉亚", "Europe", "President of Georgia", "格鲁吉亚总统", 6, 12, "Mikheil_Kavelashvili_-_President_of_Georgia.jpg"],
  ["irakli-kobakhidze", "Irakli Kobakhidze", "伊拉克利·科巴希泽", "GE", "Georgia", "格鲁吉亚", "Europe", "Prime Minister of Georgia", "格鲁吉亚总理", 0, 0, "Irakli Kobakhidze, Georgian Prime Minister, at the European Commission.jpg"],
  ["irakli-chikovani", "Irakli Chikovani", "伊拉克利·奇科瓦尼", "GE", "Georgia", "格鲁吉亚", "Europe", "Deputy Prime Minister and Minister of Defence", "副总理兼国防部长", 0, 0, "Georgia Minister of Defense Irakli Chikovani (ირაკლი ჩიქოვანი) upon the conclusion of the 23rd iteration of the Ukraine Defense Contact Group at NATO Headquarters in Brussels, Belgium, June 13, 2024 (cropped).jpg"],
  ["ilham-aliyev", "Ilham Aliyev", "伊利哈姆·阿利耶夫", "AZ", "Azerbaijan", "阿塞拜疆", "Asia", "President of Azerbaijan", "阿塞拜疆总统", 10, 13, "Ilham_Aliyev,_December_2025_(cropped).jpg"],
  ["ali-asadov", "Ali Asadov", "阿里·阿萨多夫", "AZ", "Azerbaijan", "阿塞拜疆", "Europe", "Prime Minister of Azerbaijan", "阿塞拜疆总理", 0, 0, "Али Асадов (25-08-2022).jpg"],
  ["jeyhun-bayramov", "Jeyhun Bayramov", "耶洪·巴伊拉莫夫", "AZ", "Azerbaijan", "阿塞拜疆", "Europe", "Minister of Foreign Affairs", "阿塞拜疆外交部长", 0, 0, "2022 Jeyhun Bayramov (cropped).jpg"],
  ["zakir-hasanov", "Zakir Hasanov", "扎基尔·哈桑诺夫", "AZ", "Azerbaijan", "阿塞拜疆", "Europe", "Minister of Defence", "阿塞拜疆国防部长", 0, 0, "Zakir Hasanov (2018).jpg"],
  ["nikol-pashinyan", "Nikol Pashinyan", "尼科尔·帕希尼扬", "AM", "Armenia", "亚美尼亚", "Asia", "Prime Minister of Armenia", "亚美尼亚总理", 9, 11, "Kätlemine_Armeenia_peaminister_Pashinyan'iga_(552477480461).jpg"],
  ["ararat-mirzoyan", "Ararat Mirzoyan", "阿拉拉特·米尔佐扬", "AM", "Armenia", "亚美尼亚", "Europe", "Minister of Foreign Affairs", "亚美尼亚外交部长", 0, 0, "Armenian Speaker Ararat Mirzoyan, Yerevan, 25 November 2019 (cropped).jpg"],
  ["gitanas-nauseda", "Gitanas Nausėda", "吉塔纳斯·瑙塞达", "LT", "Lithuania", "立陶宛", "Europe", "President of Lithuania", "立陶宛总统", 8, 6, "Prime_Minister_Petteri_Orpo_and_President_of_Lithuania_Gitanas_Nausėda_met_in_Helsinki_2_September.jpg"],
  ["mindaugas-sinkevicius", "Mindaugas Sinkevičius", "明道加斯·辛克维丘斯", "LT", "Lithuania", "立陶宛", "Europe", "Prime Minister of Lithuania", "立陶宛总理", 0, 0, "Mindaugas Sinkevičius in August 2026.jpg"],
  ["inga-ruginiene", "Inga Ruginienė", "因加·鲁吉尼埃内", "LT", "Lithuania", "立陶宛", "Europe", "Minister of Social Security and Labour", "社会保障与劳动部长", 0, 0, "Ruginienė meeting Metsola 2026 (cropped).jpg"],
  ["kestutis-budrys", "Kęstutis Budrys", "肯斯图蒂斯·布德里斯", "LT", "Lithuania", "立陶宛", "Europe", "Minister of Foreign Affairs", "立陶宛外交部长", 0, 0, "Kęstutis Budrys (Kęstutis Budrysega) 2025 (cropped).jpg"],
  ["edgars-rinkevics", "Edgars Rinkēvičs", "埃德加斯·林克维奇斯", "LV", "Latvia", "拉脱维亚", "Europe", "President of Latvia", "拉脱维亚总统", 7, 5, "Edgars_Rinkēvičs_in_2026.jpg"],
  ["andris-kulbergs", "Andris Kulbergs", "安德里斯·库尔柏格斯", "LV", "Latvia", "拉脱维亚", "Europe", "Prime Minister of Latvia", "拉脱维亚总理", 0, 0, "Andris Kulbergs 2023 (cropped).jpg"],
  ["alar-karis", "Alar Karis", "阿拉尔·卡里斯", "EE", "Estonia", "爱沙尼亚", "Europe", "President of Estonia", "爱沙尼亚总统", 8, 5, "Alar_Karis,_February_18,_2026_(cropped).jpg"],
  ["kristen-michal", "Kristen Michal", "克里斯滕·米哈尔", "EE", "Estonia", "爱沙尼亚", "Europe", "Prime Minister of Estonia", "爱沙尼亚总理", 6, 7, "Kristen_Michal_in_2026.jpg"],
  ["margus-tsahkna", "Margus Tsahkna", "马古斯·萨克纳", "EE", "Estonia", "爱沙尼亚", "Europe", "Minister of Foreign Affairs", "爱沙尼亚外交部长", 0, 0, "Margus Tsahkna (2024) (cropped).jpg"],
  ["rosen-zhelyazkov", "Rosen Zhelyazkov", "罗森·热利亚兹科夫", "BG", "Bulgaria", "保加利亚", "Europe", "Prime Minister of Bulgaria", "保加利亚总理", 6, 8],
  ["rumen-radev", "Rumen Radev", "鲁门·拉德夫", "BG", "Bulgaria", "保加利亚", "Europe", "President of Bulgaria", "保加利亚总统", 9, 10, "Official_portrait_of_Rumen_Radev_(2026)_(cropped).jpg"],
  ["boyko-borisov", "Boyko Borisov", "博伊科·鲍里索夫", "BG", "Bulgaria", "保加利亚", "Europe", "Leader of GERB", "保加利亚欧洲发展公民党主席", 0, 0, "Boyko Borissov 2017-11-03.jpg"],
  ["vasil-terziev", "Vasil Terziev", "瓦西尔·泰尔齐耶夫", "BG", "Bulgaria", "保加利亚", "Europe", "Mayor of Sofia", "索非亚市市长", 0, 0, "Sofia Asia Fest 2026 - Bulgaria Mayor of Sofia - Vasil Terziev 02.jpg"],
  ["hristijan-mickoski", "Hristijan Mickoski", "赫里斯蒂扬·米茨科斯基", "MK", "North Macedonia", "北马其顿", "Europe", "Prime Minister of North Macedonia", "北马其顿总理", 6, 8, "Hristijan_Mickoski_official_portrait_2024_(cropped).jpg"],
  ["timco-mucunski", "Timčo Mucunski", "蒂姆乔·穆聪斯基", "MK", "North Macedonia", "北马其顿", "Europe", "Minister of Foreign Affairs", "北马其顿外交部长", 0, 0, "Timco Mucunski 2015.jpg"],
  ["jakov-milatovic", "Jakov Milatović", "雅科夫·米拉托维奇", "ME", "Montenegro", "黑山", "Europe", "President of Montenegro", "黑山总统", 6, 7],
  ["milojko-spajic", "Milojko Spajić", "米洛伊科·斯帕伊奇", "ME", "Montenegro", "黑山", "Europe", "Prime Minister of Montenegro", "黑山总理", 0, 0, "Milojko Spajić at EU-Montenegro Intergovernmental Conference European Council on 26 June 2024 (cropped).jpg"],
  ["ervin-ibrahimovic", "Ervin Ibrahimović", "埃尔温·易卜拉希莫维奇", "ME", "Montenegro", "黑山", "Europe", "Vice President of the Parliament of Montenegro", "黑山议会副议长", 0, 0, "EPP Western Balkans Summit, 5 October 2021, Ljubljana (51554945574) (cropped).jpg"],
  ["dragan-krapovic", "Dragan Krapović", "德拉甘·克拉波维奇", "ME", "Montenegro", "黑山", "Europe", "Member of the Parliament of Montenegro", "黑山议会议员", 0, 0, "2025 Dragan Krapović Minister of Defence of Montenegro (cropped).jpg"],
  ["janez-jansa", "Janez Janša", "亚内兹·扬沙", "SI", "Slovenia", "斯洛文尼亚", "Europe", "Prime Minister of Slovenia", "斯洛文尼亚总理", 0, 0, "Janez Janša official portrait 2026 (cropped 3).jpg"],
  ["natasa-pirc-musar", "Nataša Pirc Musar", "娜塔莎·皮尔茨·穆萨尔", "SI", "Slovenia", "斯洛文尼亚", "Europe", "President of Slovenia", "斯洛文尼亚总统", 0, 0, "Nataša Pirc Musar 2026.jpg"],
  ["robert-golob", "Robert Golob", "罗伯特·戈洛布", "SI", "Slovenia", "斯洛文尼亚", "Europe", "Leader of the Freedom Movement", "自由运动党主席", 0, 0, "Izjava predsednika vlade o (55052776117) (cropped).jpg"],
  ["kristrun-frostadottir", "Kristrún Frostadóttir", "克丽丝特伦·弗罗斯塔多蒂尔", "IS", "Iceland", "冰岛", "Europe", "Prime Minister of Iceland", "冰岛总理", 0, 0, "NYCW 2026 - Kristrún Frostadóttir 09 (cropped).jpg"],
  ["thorgerdur-katrin-gunnarsdottir", "Þorgerður Katrín Gunnarsdóttir", "索尔杰聚尔·卡特琳·居纳尔斯多蒂尔", "IS", "Iceland", "冰岛", "Europe", "Minister for Foreign Affairs", "冰岛外交部长", 0, 0, "Thorgerdur K. Gunnarsdottir, Islands kulturminister.jpg"],
  ["robert-abela", "Robert Abela", "罗伯特·阿贝拉", "MT", "Malta", "马耳他", "Europe", "Prime Minister of Malta", "马耳他总理", 0, 0, "Robert Abela, 2025.06.26 (03) (cropped).jpg"],
  ["ian-borg", "Ian Borg", "伊恩·博格", "MT", "Malta", "马耳他", "Europe", "Deputy Prime Minister and Minister for Health", "副总理兼卫生部长", 0, 0, "Ian Borg (cropped).jpg"],
  ["nikos-christodoulides", "Nikos Christodoulides", "尼科斯·赫里斯托祖利季斯", "CY", "Cyprus", "塞浦路斯", "Europe", "President of Cyprus", "塞浦路斯总统", 0, 0, "Nikos CHRISTODOULIDES (cropped).jpg"],
  ["constantinos-kombos", "Constantinos Kombos", "康斯塔尼诺斯·孔博斯", "CY", "Cyprus", "塞浦路斯", "Europe", "Minister of Foreign Affairs", "塞浦路斯外交部长", 0, 0, "2026 Constantinos Kombos (cropped).jpg"],
];

// ---- Asia ----
const ASIA: Row[] = [
  ["kim-jong-un", "Kim Jong Un", "金正恩", "KP", "North Korea", "朝鲜", "Asia", "Supreme Leader of North Korea", "朝鲜最高领导人", 9, 31, "Kim_Jong-un_and_Vladimir_Putin_(2023-09-13)_12_(cropped_2).jpg"],
  ["wang-huning", "Wang Huning", "王沪宁", "CN", "China PR", "中华人民共和国", "Asia", "Chairman of the CPPCC", "全国政协主席", 12, 9, "Wang_Huning_2024.jpg"],
  ["zhao-leji", "Zhao Leji", "赵乐际", "CN", "China PR", "中华人民共和国", "Asia", "Chairman of the NPC Standing Committee", "全国人大常委会委员长", 11, 8, "Zhao_Leji_meets_Keir_Starmer_Jan_2026.jpg"],
  ["cai-qi", "Cai Qi", "蔡奇", "CN", "China PR", "中华人民共和国", "Asia", "Member of the Politburo Standing Committee", "中央政治局常委", 10, 7, "2025年蔡奇书记.jpg"],
  ["ding-xuexiang", "Ding Xuexiang", "丁薛祥", "CN", "China PR", "中华人民共和国", "Asia", "Vice Premier of China PR", "国务院副总理", 9, 6, "Ding_Xuexiang_EU_2024_(cropped).jpg"],
  ["li-xi", "Li Xi", "李希", "CN", "China PR", "中华人民共和国", "Asia", "Secretary of the Central Commission for Discipline Inspection", "中央纪委书记", 9, 7, "Li_Xi_(cropped)_(2025)_01.jpg"],
  ["john-lee", "John Lee Ka-chiu", "李家超", "HK", "Hong Kong", "香港", "Asia", "Chief Executive of Hong Kong", "香港行政长官", 0, 0, "Inmediahk - John Lee 2023 (cropped).jpg"],
  ["eric-chan", "Eric Chan", "陈国基", "HK", "Hong Kong", "香港", "Asia", "Chief Secretary for Administration", "政务司司长", 0, 0, "特首辦主任陳國基5.jpg"],
  ["paul-chan", "Paul Chan Mo-po", "陈茂波", "HK", "Hong Kong", "香港", "Asia", "Financial Secretary", "财政司司长", 0, 0, "Paul Chan Mo-po 20260219.jpg"],
  ["paul-lam", "Paul Lam", "林定国", "HK", "Hong Kong", "香港", "Asia", "Secretary for Justice", "律政司司长", 0, 0, "Paul Lam 2023.jpg"],
  ["regina-ip", "Regina Ip", "叶刘淑仪", "HK", "Hong Kong", "香港", "Asia", "Convenor of the Executive Council", "行政会议召集人", 0, 0, "Regina-ip-drops-out-8.jpg"],
  ["starry-lee", "Starry Lee", "李慧琼", "HK", "Hong Kong", "香港", "Asia", "President of the Legislative Council", "立法会主席", 0, 0, "Starry Lee 202601.jpg"],
  ["chris-tang", "Chris Tang", "邓炳强", "HK", "Hong Kong", "香港", "Asia", "Secretary for Security", "保安局局长", 0, 0, "Tang Ping-keung 20191122.png"],
  ["bernadette-linn", "Bernadette Linn", "甯汉豪", "HK", "Hong Kong", "香港", "Asia", "Secretary for Development", "发展局局长", 0, 0, "Bernadette Linn 20230817.jpg"],
  ["tommy-cheung", "Tommy Cheung", "张宇人", "HK", "Hong Kong", "香港", "Asia", "Member of the Executive Council", "行政会议成员", 0, 0, "Cheung Yu-yan in 2017 (cropped).jpg"],
  ["hamad-bin-isa", "Hamad bin Isa Al Khalifa", "哈马德·本·伊萨·阿勒哈利法", "BH", "Bahrain", "巴林", "Asia", "King of Bahrain", "巴林国王", 7, 9, "Bilateral_Meeting_with_King_Hamad_bin_Isa_Al_Khalifa_-_54551307222_(cropped).jpg"],
  ["tamim-bin-hamad", "Tamim bin Hamad Al Thani", "塔米姆·本·哈马德·阿勒萨尼", "QA", "Qatar", "卡塔尔", "Asia", "Emir of Qatar", "卡塔尔埃米尔", 10, 9, "Emir_of_Qatar_on_February_19,_2025_(cropped).jpg"],
  ["haitham-bin-tariq", "Haitham bin Tariq", "海赛姆·本·塔里克", "OM", "Oman", "阿曼", "Asia", "Sultan of Oman", "阿曼苏丹", 8, 5, "Sultan_Haitham_bin_Tariq_(cropped).jpg"],
  ["abdullah-ii", "Abdullah II", "阿卜杜拉二世", "JO", "Jordan", "约旦", "Asia", "King of Jordan", "约旦国王", 11, 10, "Abdullah_II_portrait_crop_3_at_10_Downing_Street_June_2025.jpg"],
  ["ahmed-al-sharaa", "Ahmed al-Sharaa", "艾哈迈德·沙拉", "SY", "Syria", "叙利亚", "Asia", "President of Syria", "叙利亚总统", 8, 15, "Ahmed_al-Sharaa,_President_of_Syria,_in_March_2026.jpg"],
  ["masoud-pezeshkian", "Masoud Pezeshkian", "马苏德·佩泽什基安", "IR", "Iran", "伊朗", "Asia", "President of Iran", "伊朗总统", 12, 18, "Masoud_Pezeshkian_2025_(cropped).jpg"],
  ["ali-khamenei", "Ali Khamenei", "阿里·哈梅内伊", "IR", "Iran", "伊朗", "Asia", "Supreme Leader of Iran", "伊朗最高领袖", 8, 26, "Ali_Khamenei_Nowruz_message_official_portrait_1397_02_(3_x_4_cropped).jpg"],
  ["kassym-jomart-tokayev", "Kassym-Jomart Tokayev", "卡瑟姆若马尔特·托卡耶夫", "KZ", "Kazakhstan", "哈萨克斯坦", "Asia", "President of Kazakhstan", "哈萨克斯坦总统", 10, 11, "President_Masato_Kanda_meets_with_Kazakhstan_President_Kassym-Jomart_Tokayev_(cropped).jpg"],
  ["shavkat-mirziyoyev", "Shavkat Mirziyoyev", "沙夫卡特·米尔济约耶夫", "UZ", "Uzbekistan", "乌兹别克斯坦", "Asia", "President of Uzbekistan", "乌兹别克斯坦总统", 9, 8, "Vladimir_Putin_and_Shavkat_Mirziyoyev_(2025-05-09)_(Shavkat_Mirziyoyev_1).jpg"],
  ["emomali-rahmon", "Emomali Rahmon", "埃莫马利·拉赫蒙", "TJ", "Tajikistan", "塔吉克斯坦", "Asia", "President of Tajikistan", "塔吉克斯坦总统", 7, 10, "Emomali_Rahmon_in_2026.jpg"],
  ["sadyr-japarov", "Sadyr Japarov", "萨德尔·扎帕罗夫", "KG", "Kyrgyzstan", "吉尔吉斯斯坦", "Asia", "President of Kyrgyzstan", "吉尔吉斯斯坦总统", 8, 9, "Sadyr_Japarov_(2024_Victory_Day,_cropped).jpg"],
  ["serdar-berdimuhamedow", "Serdar Berdimuhamedow", "谢尔达尔·别尔德穆哈梅多夫", "TM", "Turkmenistan", "土库曼斯坦", "Asia", "President of Turkmenistan", "土库曼斯坦总统", 6, 9, "Serdar_Berdimuhamedov_on_December_20,_2025_(cropped).jpg"],
  ["muhammad-yunus", "Muhammad Yunus", "穆罕默德·尤努斯", "BD", "Bangladesh", "孟加拉国", "Asia", "Chief Adviser of Bangladesh", "孟加拉国首席顾问", 11, 10, "Muhammad_Yunus_speaking_at_Jamuna_State_Guesthouse,_Dhaka_2026-02-16_(cropped).jpg"],
  ["sushila-karki", "Sushila Karki", "苏希拉·卡尔基", "NP", "Nepal", "尼泊尔", "Asia", "Prime Minister of Nepal", "尼泊尔总理", 8, 7, "Sushila_Karki.jpg"],
  ["anura-kumara-dissanayake", "Anura Kumara Dissanayake", "阿努拉·库马拉·迪萨纳亚克", "LK", "Sri Lanka", "斯里兰卡", "Asia", "President of Sri Lanka", "斯里兰卡总统", 10, 8, "Dissanayake_2026.jpg"],
  ["mohamed-muizzu", "Mohamed Muizzu", "穆罕默德·穆伊祖", "MV", "Maldives", "马尔代夫", "Asia", "President of the Maldives", "马尔代夫总统", 7, 9, "Dr_Muizzu_in_December_2023.jpg"],
  ["thongloun-sisoulith", "Thongloun Sisoulith", "通伦·西苏里", "LA", "Laos", "老挝", "Asia", "General Secretary of Laos", "老挝人民革命党总书记", 7, 6, "Thongloun_Sisoulith_meets_Putin_2026.jpg"],
  ["hun-manet", "Hun Manet", "洪玛奈", "KH", "Cambodia", "柬埔寨", "Asia", "Prime Minister of Cambodia", "柬埔寨首相", 8, 10, "Hun_Manet_on_May_30,_2025_(cropped_2).jpg"],
  ["hun-sen", "Hun Sen", "洪森", "KH", "Cambodia", "柬埔寨", "Asia", "President of the Senate of Cambodia", "柬埔寨参议院主席", 7, 13, "Hun_Sen_July_2019.jpg"],
  ["jose-ramos-horta", "José Ramos-Horta", "若泽·拉莫斯·奥尔塔", "TL", "Timor-Leste", "东帝汶", "Asia", "President of Timor-Leste", "东帝汶总统", 7, 5, "Portrait_of_Jose_Ramos-Horta.jpg"],
  ["xanana-gusmao", "Xanana Gusmão", "沙纳纳·古斯芒", "TL", "Timor-Leste", "东帝汶", "Asia", "Prime Minister of Timor-Leste", "东帝汶总理", 6, 6, "PM_Kishida_meeting_with_PM_Gusmão_of_Timor-Leste_(cropped).jpg"],
  ["hassanal-bolkiah", "Hassanal Bolkiah", "哈桑纳尔·博尔基亚", "BN", "Brunei", "文莱", "Asia", "Sultan of Brunei", "文莱苏丹", 8, 7, "Sultan_Hassanal_Bolkiah_-_53857993945.jpg"],
  ["ishaq-dar", "Ishaq Dar", "伊沙克·达尔", "PK", "Pakistan", "巴基斯坦", "Asia", "Deputy Prime Minister of Pakistan", "巴基斯坦副总理", 6, 9],
  ["shehbaz-sharif", "Shehbaz Sharif", "夏巴兹·谢里夫", "PK", "Pakistan", "巴基斯坦", "Asia", "Prime Minister of Pakistan", "巴基斯坦总理", 10, 14, "Economic_Cooperation_Organization_July_2025_-_1751655083_(cropped).jpg"],
  ["asif-ali-zardari", "Asif Ali Zardari", "阿西夫·阿里·扎尔达里", "PK", "Pakistan", "巴基斯坦", "Asia", "President of Pakistan", "巴基斯坦总统", 7, 12, "Asif_Ali_Zardari_-_2024_(3x4_cropped).jpg"],
  ["hassan-sheikh-mohamud", "Hassan Sheikh Mohamud", "哈桑·谢赫·马哈茂德", "SO", "Somalia", "索马里", "Africa", "President of Somalia", "索马里总统", 6, 9, "His_Excellency_President_Hassan_Sheikh_Mohamud_(3x4_cropped).jpg"],
  ["mahmoud-abbas", "Mahmoud Abbas", "马哈茂德·阿巴斯", "PS", "Palestine", "巴勒斯坦", "Asia", "President of Palestine", "巴勒斯坦总统", 8, 14, "Mahmoud_Abbas_2026-01-22.jpg"],
  ["yoweri-museveni", "Yoweri Museveni", "约韦里·穆塞韦尼", "UG", "Uganda", "乌干达", "Africa", "President of Uganda", "乌干达总统", 7, 12, "Museveni_July_2012_(3x4_cropped).jpg"],
  ["paul-kagame", "Paul Kagame", "保罗·卡加梅", "RW", "Rwanda", "卢旺达", "Africa", "President of Rwanda", "卢旺达总统", 9, 11, "Paul_Kagame_2024_(cropped).jpg"],
  ["felix-tshisekedi", "Félix Tshisekedi", "费利克斯·齐塞克迪", "CD", "DR Congo", "刚果（金）", "Africa", "President of DR Congo", "刚果（金）总统", 7, 12, "Felix_Tshisekedi,_President_of_the_Democratic_Republic_of_the_Congo_(55078564106)_(cropped).jpg"],
  ["denis-sassou-nguesso", "Denis Sassou Nguesso", "德尼·萨苏-恩格索", "CG", "Congo", "刚果（布）", "Africa", "President of Congo", "刚果（布）总统", 5, 9, "Denis_Sassou_Nguesso_on_April_29,_2026_(cropped).jpg"],
  ["brice-oligui-nguema", "Brice Oligui Nguema", "布里斯·奥利吉·恩圭马", "GA", "Gabon", "加蓬", "Africa", "President of Gabon", "加蓬总统", 7, 8, "Brice_Oligui_Nguema_2025.png"],
  ["teodoro-obiang", "Teodoro Obiang Nguema", "特奥多罗·奥比昂·恩圭马", "GQ", "Equatorial Guinea", "赤道几内亚", "Africa", "President of Equatorial Guinea", "赤道几内亚总统", 4, 11, "2026_Teodoro_Obiang_(cropped).jpg"],
  ["faustin-archange-touadera", "Faustin-Archange Touadéra", "福斯坦-阿尔尚热·图瓦德拉", "CF", "Central African Republic", "中非共和国", "Africa", "President of the Central African Republic", "中非共和国总统", 5, 8, "Visit_of_Faustin-Archange_Touadéra,_President_of_the_Central_African_Republic,_to_the_European_Commission_(P067074-430913,_cropped).jpg"],
  ["mahamat-deby", "Mahamat Déby", "穆罕默德·代比", "TD", "Chad", "乍得", "Africa", "President of Chad", "乍得总统", 6, 9, "Mahamat_Déby_(2).jpg"],
  ["ismael-omar-gueller", "Ismaïl Omar Guelleh", "伊斯梅尔·奥马尔·盖莱", "DJ", "Djibouti", "吉布提", "Africa", "President of Djibouti", "吉布提总统", 5, 8, "Ismail_Omar_Guelleh_2018.jpg"],
  ["abiy-ahmed", "Abiy Ahmed", "阿比·艾哈迈德", "ET", "Ethiopia", "埃塞俄比亚", "Africa", "Prime Minister of Ethiopia", "埃塞俄比亚总理", 10, 13, "Prime_Minister_of_Ethiopia_Abiy_Ahmed_Ali_(cropped).jpg"],
  ["taye-atske-selassie", "Taye Atske Selassie", "塔耶·阿茨克·塞拉西", "ET", "Ethiopia", "埃塞俄比亚", "Africa", "President of Ethiopia", "埃塞俄比亚总统", 6, 7, "Taye_Atske_Selassie_MFA_Portrait.jpg"],
  ["isaias-afwerki", "Isaias Afwerki", "伊萨亚斯·阿费沃基", "ER", "Eritrea", "厄立特里亚", "Africa", "President of Eritrea", "厄立特里亚总统", 4, 10, "Isaias_Afwerki_2024_(cropped).jpg"],
  ["salva-kiir", "Salva Kiir Mayardit", "萨尔瓦·基尔·马亚尔迪特", "SS", "South Sudan", "南苏丹", "Africa", "President of South Sudan", "南苏丹总统", 5, 11],
  ["john-mahama", "John Mahama", "约翰·马哈马", "GH", "Ghana", "加纳", "Africa", "President of Ghana", "加纳总统", 10, 9, "John_Mahama_in_South_Korea_2026.jpeg"],
  ["hakainde-hichilema", "Hakainde Hichilema", "哈凯恩德·希奇莱马", "ZM", "Zambia", "赞比亚", "Africa", "President of Zambia", "赞比亚总统", 8, 9, "Hakainde_Hichilema_2022_(cropped).jpg"],
  ["irfaan-ali", "Irfaan Ali", "伊尔凡·阿里", "GY", "Guyana", "圭亚那", "South America", "President of Guyana", "圭亚那总统", 8, 7, "Irfaan_Ali_(2026-10-29)_(cropped).jpg"],
  ["rodrigo-paz", "Rodrigo Paz", "罗德里戈·帕斯", "BO", "Bolivia", "玻利维亚", "South America", "President of Bolivia", "玻利维亚总统", 7, 8, "Rodrigo_Paz_enero_2026.jpg"],
  ["santiago-pena", "Santiago Peña", "圣地亚哥·培尼亚", "PY", "Paraguay", "巴拉圭", "South America", "President of Paraguay", "巴拉圭总统", 8, 9, "Santiago_Peña_junio_2026.jpg"],
  ["yamandu-orsi", "Yamandú Orsi", "亚曼杜·奥尔西", "UY", "Uruguay", "乌拉圭", "South America", "President of Uruguay", "乌拉圭总统", 8, 7, "Yamandú_Orsi_2025.jpg"],
  ["nicolas-maduro", "Nicolás Maduro", "尼古拉斯·马杜罗", "VE", "Venezuela", "委内瑞拉", "South America", "President of Venezuela", "委内瑞拉总统", 9, 27, "Nicolás_Maduro_official_portrait_(cropped_2).png"],
  ["maria-corina-machado", "María Corina Machado", "玛丽亚·科丽娜·马查多", "VE", "Venezuela", "委内瑞拉", "South America", "Opposition Leader of Venezuela", "委内瑞拉反对派领袖", 16, 9, "Nobel_Peace_Prize_2025_-_María_Corina_Machado_press_conference_(3x4_cropped).jpg"],
  ["edmundo-gonzalez", "Edmundo González", "埃德蒙多·冈萨雷斯", "VE", "Venezuela", "委内瑞拉", "South America", "Opposition Candidate of Venezuela", "委内瑞拉反对派候选人", 11, 8, "Edmundo_González_Urrutia.jpg"],
  ["daniel-ortega", "Daniel Ortega", "丹尼尔·奥尔特加", "NI", "Nicaragua", "尼加拉瓜", "North America", "President of Nicaragua", "尼加拉瓜总统", 5, 16, "Daniel_Ortega_on_July_20,_2024.jpg"],
  ["nayib-bukele", "Nayib Bukele", "纳伊布·布克莱", "SV", "El Salvador", "萨尔瓦多", "North America", "President of El Salvador", "萨尔瓦多总统", 17, 12, "Presidente_Nayib_Bukele_(cropped).jpg"],
  ["bernardo-arevalo", "Bernardo Arévalo", "贝尔纳多·阿雷瓦洛", "GT", "Guatemala", "危地马拉", "North America", "President of Guatemala", "危地马拉总统", 9, 10, "Retrato_oficial_de_Presidente_Bernardo_Arévalo_(cropped).jpg"],
  ["xiomara-castro", "Xiomara Castro", "希奥玛拉·卡斯特罗", "HN", "Honduras", "洪都拉斯", "North America", "President of Honduras", "洪都拉斯总统", 8, 11, "Xiomara_Castro_2023.jpg"],
  ["nasry-asfura", "Nasry Asfura", "纳斯里·阿斯富拉", "HN", "Honduras", "洪都拉斯", "North America", "President-elect of Honduras", "洪都拉斯当选总统", 7, 8, "Honduras_President_Nasry_Asfura.jpg"],
  ["laurent-saint-cyr", "Laurent Saint-Cyr", "洛朗·圣西尔", "HT", "Haiti", "海地", "North America", "President of Haiti", "海地总统", 5, 9, "Laurent_Saint-Cyr_2025.jpg"],
  ["luis-abinader", "Luis Abinader", "路易斯·阿比纳德尔", "DO", "Dominican Republic", "多米尼加", "North America", "President of the Dominican Republic", "多米尼加总统", 9, 8, "Sergio_Mattarella_e_Luis_Rodolfo_Abinader_al_Quirinale_2024_(2)_(cropped).jpg"],
  ["miguel-diaz-canel", "Miguel Díaz-Canel", "米格尔·迪亚斯-卡内尔", "CU", "Cuba", "古巴", "North America", "President of Cuba", "古巴总统", 6, 14, "Miguel_Diaz-Canel_on_July_7,_2025_(cropped).jpg"],
  ["andrew-holness", "Andrew Holness", "安德鲁·霍尔尼斯", "JM", "Jamaica", "牙买加", "North America", "Prime Minister of Jamaica", "牙买加总理", 8, 8, "Secretary_Rubio_Holds_Joint_Press_Availability_with_Jamaican_Prime_Minister_(54412137881)_(cropped).jpg"],
  ["mia-mottley", "Mia Mottley", "米娅·莫特利", "BB", "Barbados", "巴巴多斯", "North America", "Prime Minister of Barbados", "巴巴多斯总理", 10, 6, "Foreign_Secretary_Yvette_Cooper_meets_with_Barbados_Prime_Minister_-_5535661749_(cropped).jpg"],
  ["philip-davis", "Philip Davis", "菲利普·戴维斯", "BS", "Bahamas", "巴哈马", "North America", "Prime Minister of the Bahamas", "巴哈马总理", 6, 7, "Philip_\"Brave\"_Davis_(profile).jpg"],
  ["gaston-browne", "Gaston Browne", "加斯顿·布朗", "AG", "Antigua and Barbuda", "安提瓜和巴布达", "North America", "Prime Minister of Antigua and Barbuda", "安提瓜和巴布达总理", 5, 6, "Gaston_Browne_Buckingham_Palace_reception_(3x4_cropped).jpg"],
  ["ralph-gonsalves", "Ralph Gonsalves", "拉尔夫·冈萨维斯", "VC", "Saint Vincent and the Grenadines", "圣文森特和格林纳丁斯", "North America", "Prime Minister of Saint Vincent", "圣文森特总理", 5, 6, "Ralph Gonsalves 2004.jpg"],
  ["dickon-mitchell", "Dickon Mitchell", "迪肯·米切尔", "GD", "Grenada", "格林纳达", "North America", "Prime Minister of Grenada", "格林纳达总理", 5, 5, "Prime_Minister_of_Grenada_Mr._Dickon_Mitchell.jpg"],
  ["terrance-drew", "Terrance Drew", "特伦斯·德鲁", "KN", "Saint Kitts and Nevis", "圣基茨和尼维斯", "North America", "Prime Minister of Saint Kitts and Nevis", "圣基茨和尼维斯总理", 5, 5],
  ["philip-j-pierre", "Philip J. Pierre", "菲利普·J·皮埃尔", "LC", "Saint Lucia", "圣卢西亚", "North America", "Prime Minister of Saint Lucia", "圣卢西亚总理", 5, 5, "Philip_Pierre_2025_(cropped).jpg"],
];

export const LEADERS_PART2 = build([...EUROPE, ...ASIA]);


// ---- Africa (clean: no duplicates of parts 1-2, no deceased) ----
const AFRICA2: Row[] = [
  ["bassirou-diomaye-faye", "Bassirou Diomaye Faye", "巴西鲁·迪奥马耶·法耶", "SN", "Senegal", "塞内加尔", "Africa", "President of Senegal", "塞内加尔总统", 9, 8, "Bassirou_Diomaye_Faye_9_juillet_2025_Washington_DC_(cropped).jpg"],
  ["alassane-ouattara", "Alassane Ouattara", "阿拉萨内·瓦塔拉", "CI", "Côte d'Ivoire", "科特迪瓦", "Africa", "President of Côte d'Ivoire", "科特迪瓦总统", 8, 10, "Alassane_Ouattara_-_2024_(cropped).jpg"],
  ["faure-gnassingbe", "Faure Gnassingbé", "福雷·纳辛贝", "TG", "Togo", "多哥", "Africa", "President of Togo", "多哥总统", 5, 9, "Fumio_Kishida_and_Faure_Gnassingbé_before_the_funeral_of_Shinzo_Abe_(1)_(cropped).jpg"],
  ["patrice-talon", "Patrice Talon", "帕特里斯·塔隆", "BJ", "Benin", "贝宁", "Africa", "President of Benin", "贝宁总统", 7, 8, "On_May_23,_2024,_Benin_President_Patrice_Talon_visited_Brazil.jpg"],
  ["joseph-boakai", "Joseph Boakai", "约瑟夫·博阿凯", "LR", "Liberia", "利比里亚", "Africa", "President of Liberia", "利比里亚总统", 7, 8, "Joseph_Boakai_in_Yokohama_(cropped).jpg"],
  ["julius-maada-bio", "Julius Maada Bio", "朱利叶斯·马达·比奥", "SL", "Sierra Leone", "塞拉利昂", "Africa", "President of Sierra Leone", "塞拉利昂总统", 6, 9, "Julius_Maada_Bio_-_2023_(cropped).jpg"],
  ["umaro-sissoco-embalo", "Umaro Sissoco Embaló", "乌马罗·西索科·恩巴洛", "GW", "Guinea-Bissau", "几内亚比绍", "Africa", "President of Guinea-Bissau", "几内亚比绍总统", 5, 8, "Umaro_Sissoco_Embaló_White_House_(3x4_cropped).jpg"],
  ["mamady-doumbouya", "Mamady Doumbouya", "马马迪·敦布亚", "GN", "Guinea", "几内亚", "Africa", "President of Guinea", "几内亚总统", 6, 9, "Mamadi_Doumbouya_2022.jpg"],
  ["ibrahim-traore", "Ibrahim Traoré", "易卜拉欣·特拉奥雷", "BF", "Burkina Faso", "布基纳法索", "Africa", "President of Burkina Faso", "布基纳法索总统", 8, 9, "Zenit-Slavia_Pr_(1).jpg"],
  ["assimi-goita", "Assimi Goïta", "阿西米·戈伊塔", "ML", "Mali", "马里", "Africa", "President of Mali", "马里总统", 6, 10, "Assimi_Goita_at_the_Kremlin_(2026-10-30)_(cropped).jpg"],
  ["abdourahamane-tiani", "Abdourahamane Tiani", "阿卜杜拉哈曼·蒂亚尼", "NE", "Niger", "尼日尔", "Africa", "President of Niger", "尼日尔总统", 5, 10, "Abdourahamane_Tiani_in_2024_(cropped).png"],
  ["joao-lourenco", "João Lourenço", "若昂·洛伦索", "AO", "Angola", "安哥拉", "Africa", "President of Angola", "安哥拉总统", 7, 10, "23.05.2025_-_Chegada_do_Presidente_da_República_de_Angola,_João_Lourenço_e_da_senhora_Ana_Dias_Lourenço_(54539887154)_(cropped).jpg"],
  ["daniel-chapo", "Daniel Chapo", "丹尼尔·查波", "MZ", "Mozambique", "莫桑比克", "Africa", "President of Mozambique", "莫桑比克总统", 7, 8, "Daniel_Chapo,_November_2025.jpg"],
  ["emmerson-mnangagwa", "Emmerson Mnangagwa", "埃默森·姆南加古瓦", "ZW", "Zimbabwe", "津巴布韦", "Africa", "President of Zimbabwe", "津巴布韦总统", 6, 12, "Emmerson_Mnangagwa_at_US-Africa_Business_Summit,_2023_(3x4).jpg"],
  ["duma-boko", "Duma Boko", "杜马·博科", "BW", "Botswana", "博茨瓦纳", "Africa", "President of Botswana", "博茨瓦纳总统", 8, 6, "Duma_Boko_2025_(cropped).jpg"],
  ["netumbo-nandi-ndaitwah", "Netumbo Nandi-Ndaitwah", "内通博·南迪-恩代特瓦", "NA", "Namibia", "纳米比亚", "Africa", "President of Namibia", "纳米比亚总统", 8, 6, "Netumbo_Nandi-Ndaitwah_2025.jpg"],
  ["samia-suluhu-hassan", "Samia Suluhu Hassan", "萨米娅·苏卢胡·哈桑", "TZ", "Tanzania", "坦桑尼亚", "Africa", "President of Tanzania", "坦桑尼亚总统", 9, 9, "Samia_Suluhu_at_the_XXIX_St_Petersburg_International_Economic_Forum_-_2026_(cropped).jpg"],
  ["michael-randrianirina", "Michael Randrianirina", "迈克尔·兰德里亚尼里纳", "MG", "Madagascar", "马达加斯加", "Africa", "President of Madagascar", "马达加斯加总统", 6, 8, "Michael_Randrianirina_in_February_2026.jpg"],
  ["wavel-ramkalawan", "Wavel Ramkalawan", "韦维尔·拉姆卡拉旺", "SC", "Seychelles", "塞舌尔", "Africa", "President of Seychelles", "塞舌尔总统", 6, 6, "Wavel_Ramkalawan_-_president_of_Seychelles_(cropped).jpg"],
  ["prithvirajsing-roopun", "Prithvirajsing Roopun", "普里特维拉杰辛格·鲁蓬", "MU", "Mauritius", "毛里求斯", "Africa", "President of Mauritius", "毛里求斯总统", 6, 6, "Prithvirajsing_Roopun_(cropped).jpg"],
  ["navin-ramgoolam", "Navin Ramgoolam", "纳文·拉姆古兰", "MU", "Mauritius", "毛里求斯", "Africa", "Prime Minister of Mauritius", "毛里求斯总理", 7, 7, "Navin_Ramgoolam,_2025.jpg"],
  ["azali-assoumani", "Azali Assoumani", "阿扎利·阿苏马尼", "KM", "Comoros", "科摩罗", "Africa", "President of Comoros", "科摩罗总统", 5, 8, "Azali_Assoumani_in_New_York_City_on_September_19,_2023_-_53199606411_(cropped).jpg"],
  ["paul-biya", "Paul Biya", "保罗·比亚", "CM", "Cameroon", "喀麦隆", "Africa", "President of Cameroon", "喀麦隆总统", 6, 14, "Paul_Biya_in_December_14th,_2022.jpg"],
  ["issa-tchiroma-bakary", "Issa Tchiroma Bakary", "伊萨·奇罗马·巴卡里", "CM", "Cameroon", "喀麦隆", "Africa", "Opposition Candidate of Cameroon", "喀麦隆反对派候选人", 7, 7, "Issa_Tchiroma_2018.jpg"],
  ["moise-katumbi", "Moïse Katumbi", "摩西·卡图姆比", "CD", "DR Congo", "刚果（金）", "Africa", "Opposition Leader of DR Congo", "刚果（金）反对派领袖", 8, 8, "Moïse_Katumbi_en_2016.tiff"],
  ["abdel-fattah-al-burhan", "Abdel Fattah al-Burhan", "阿卜杜勒·法塔赫·布尔汉", "SD", "Sudan", "苏丹", "Africa", "President of Sudan", "苏丹总统", 6, 13, "Abdel_Fattah_al-Burhan_in_April_2025_(cropped).jpg"],
  ["mohamed-hamdan-dagalo", "Mohamed Hamdan Dagalo", "穆罕默德·哈姆丹·达加洛", "SD", "Sudan", "苏丹", "Africa", "Leader of the Rapid Support Forces", "快速支援部队领导人", 3, 16, "Mohamed_Hamdan_Dagalo_2022_(cropped).jpg"],
  ["bobi-wine", "Bobi Wine", "博比·瓦因", "UG", "Uganda", "乌干达", "Africa", "Opposition Leader of Uganda", "乌干达反对派领袖", 10, 8, "Bobi_Wine_2024.png"],
  ["kizza-besigye", "Kizza Besigye", "基扎·贝西杰", "UG", "Uganda", "乌干达", "Africa", "Opposition Leader of Uganda", "乌干达反对派领袖", 7, 9, "Kizza_Besigye.png"],
];

// ---- Oceania ----
const OCEANIA: Row[] = [
  ["sussan-ley", "Sussan Ley", "苏珊·利", "AU", "Australia", "澳大利亚", "Oceania", "Leader of the Opposition of Australia", "澳大利亚反对党领袖", 9, 12, "Sussan_Ley_2019_(Higher_Quality).jpg"],
  ["chris-minns", "Chris Minns", "克里斯·明斯", "AU", "Australia", "澳大利亚", "Oceania", "Premier of New South Wales", "新南威尔士州州长", 8, 7, "Chris_Minns_2023_portrait_cropped.jpg"],
  ["jacinta-allan", "Jacinta Allan", "贾辛塔·艾伦", "AU", "Australia", "澳大利亚", "Oceania", "Premier of Victoria", "维多利亚州州长", 7, 8, "Jacinta_Allan_2025_portrait_cropped.jpg"],
  ["sitiveni-rabuka", "Sitiveni Rabuka", "西蒂韦尼·拉布卡", "FJ", "Fiji", "斐济", "Oceania", "Prime Minister of Fiji", "斐济总理", 7, 6, "2025_Sitiveni_Rabuka_(cropped).jpg"],
  ["james-marape", "James Marape", "詹姆斯·马拉佩", "PG", "Papua New Guinea", "巴布亚新几内亚", "Oceania", "Prime Minister of Papua New Guinea", "巴布亚新几内亚总理", 6, 8, "Papua_New_Guinea_Prime_Minister_James_Marape_in_Port_Moresby,_Papua_New_Guinea_on_July_27,_2023_-_230727-D-TT977-0140_(cropped).jpg"],
  ["jeremiah-manele", "Jeremiah Manele", "杰里迈亚·马内莱", "SB", "Solomon Islands", "所罗门群岛", "Oceania", "Prime Minister of Solomon Islands", "所罗门群岛总理", 5, 6, "Jeremiah_Manele_January_2026.jpg"],
  ["charlot-salwai", "Charlot Salwai", "夏洛特·萨尔维", "VU", "Vanuatu", "瓦努阿图", "Oceania", "Prime Minister of Vanuatu", "瓦努阿图总理", 5, 6, "Charlot_Salwai,_ITU_Telecom_World_2016_(cropped).jpg"],
  ["feleti-teo", "Feleti Teo", "费莱蒂·特奥", "TV", "Tuvalu", "图瓦卢", "Oceania", "Prime Minister of Tuvalu", "图瓦卢总理", 5, 4],
  ["mark-brown", "Mark Brown", "马克·布朗", "CK", "Cook Islands", "库克群岛", "Oceania", "Prime Minister of the Cook Islands", "库克群岛总理", 5, 5, "Mark_Brown_2023_(cropped).jpg"],
  ["taneti-maamau", "Taneti Maamau", "塔内蒂·马茂", "KI", "Kiribati", "基里巴斯", "Oceania", "President of Kiribati", "基里巴斯总统", 5, 6, "Taneti_Maamau_Feb_2023.jpg"],
  ["david-adeang", "David Adeang", "大卫·阿迪昂", "NR", "Nauru", "瑙鲁", "Oceania", "President of Nauru", "瑙鲁总统", 4, 5, "David_Adeang_in_July_2024_(cropped).jpg"],
  ["surangel-whipps", "Surangel Whipps Jr.", "苏兰格尔·惠普斯", "PW", "Palau", "帕劳", "Oceania", "President of Palau", "帕劳总统", 5, 5, "Surangel_Whipps_Jr_2026.jpg"],
  ["wesley-simina", "Wesley Simina", "韦斯利·西米纳", "FM", "Micronesia", "密克罗尼西亚", "Oceania", "President of Micronesia", "密克罗尼西亚总统", 4, 5, "T.H._Wesley_W._Simina.jpg"],
  ["hilda-heine", "Hilda Heine", "希尔达·海妮", "MH", "Marshall Islands", "马绍尔群岛", "Oceania", "President of the Marshall Islands", "马绍尔群岛总统", 5, 4, "President_of_the_Marshall_Islands_Hilda_Cathy_Heine.jpg"],
];

// ---- International / regional organizations (subjects = current top leader) ----
const ORGS: Row[] = [
  ["antonio-guterres", "António Guterres", "安东尼奥·古特雷斯", "UN", "United Nations", "联合国", "Global", "Secretary-General of the United Nations", "联合国秘书长", 29, 18, "Beate_Meinl-Reisinger_New-York_visit_-_March_2025_-_MGR8622_(cropped_1).jpg"],
  ["tedros-adhanom", "Tedros Adhanom Ghebreyesus", "谭德塞", "UN", "World Health Organization", "世界卫生组织", "Global", "Director-General of the WHO", "世界卫生组织总干事", 18, 15, "Tedros_Adhanom_Ghebreyesus_September_2025.jpg"],
  ["rafael-grossi", "Rafael Grossi", "拉斐尔·格罗西", "UN", "International Atomic Energy Agency", "国际原子能机构", "Global", "Director General of the IAEA", "国际原子能机构总干事", 12, 9, "Rafael_Mariano_Grossi_(00110002)_(51192184415).jpg"],
  ["ajay-banga", "Ajay Banga", "阿贾伊·班加", "UN", "World Bank", "世界银行", "Global", "President of the World Bank", "世界银行行长", 14, 10, "Ajay_Banga_portrait.jpg"],
  ["kristalina-georgieva", "Kristalina Georgieva", "克里斯塔利娜·格奥尔基耶娃", "UN", "International Monetary Fund", "国际货币基金组织", "Global", "Managing Director of the IMF", "国际货币基金组织总裁", 13, 9, "Kristalina_Georgieva_Headshot.jpg"],
  ["ngozi-okonjo-iweala", "Ngozi Okonjo-Iweala", "恩戈齐·奥孔乔-伊韦阿拉", "UN", "World Trade Organization", "世界贸易组织", "Global", "Director-General of the WTO", "世界贸易组织总干事", 15, 8, "Ngozi_Okonjo-Iweala_takes_over_as_new_WTO_Director-General,_1_March_2021_(50993534756)_(cropped).jpg"],
  ["eduardo-pedrosa", "Eduardo Pedrosa", "爱德华多·佩德罗萨", "UN", "Asia-Pacific Economic Cooperation", "亚太经合组织", "Global", "Executive Director of APEC", "亚太经合组织执行主任", 7, 5],
  ["haitham-al-ghais", "Haitham al-Ghais", "海赛姆·盖斯", "UN", "OPEC", "石油输出国组织", "Global", "Secretary General of OPEC", "石油输出国组织秘书长", 7, 8, "Außenministerin_Beate_Meinl-Reisinger_empfing_OPEC-Generalsekretär_Haitham_Al_Ghais,_2025-05-05_-_MGR3596_(cropped).jpg"],
  ["gianni-infantino", "Gianni Infantino", "詹尼·因凡蒂诺", "UN", "FIFA", "国际足联", "Global", "President of FIFA", "国际足联主席", 12, 16, "Gianni_Infantino_Argentina_v_Spain_19_July_2026-279_(cropped).jpg"],
  ["kirsty-coventry", "Kirsty Coventry", "柯丝蒂·考文垂", "UN", "International Olympic Committee", "国际奥委会", "Global", "President of the IOC", "国际奥委会主席", 11, 7, "Kirsty_Coventry_2025.jpg"],
  ["kaja-kallas", "Kaja Kallas", "卡娅·卡拉斯", "EU", "European Union", "欧盟", "Regional", "High Representative of the EU", "欧盟外交与安全政策高级代表", 12, 10, "Kaja_Kallas,_High_Representative_of_the_Union,_and_Vice-President_of_the_European_Commission_(3x4_cropped).jpg"],
  ["mark-rutte", "Mark Rutte", "马克·吕特", "EU", "NATO", "北约", "Regional", "Secretary General of NATO", "北约秘书长", 15, 12, "Mark_Rutte_NATO_Secretary_General_2026_(cropped).jpg"],
  ["spiros-kapralos", "Spiros Kapralos", "斯皮罗斯·卡普拉洛斯", "EU", "European Olympic Committees", "欧洲奥委会", "Regional", "President of the EOC", "欧洲奥委会主席", 6, 4],
  ["randhir-singh", "Randhir Singh", "兰迪尔·辛格", "UN", "Olympic Council of Asia", "亚洲奥林匹克理事会", "Regional", "President of the OCA", "亚洲奥林匹克理事会主席", 6, 5, "Photograph_of_Bhai_Randhir_Singh_posed_whilst_grasping_a_sword_in_his_hand.jpg"],
  ["mustapha-berraf", "Mustapha Berraf", "穆斯塔法·贝拉夫", "UN", "Association of National Olympic Committees of Africa", "非洲国家奥委会协会", "Regional", "President of ANOCA", "非洲国家奥委会协会主席", 5, 4],
  ["hussein-al-mussallam", "Husain Al-Musallam", "侯赛因·穆萨拉姆", "UN", "World Aquatics", "世界泳联", "Global", "President of World Aquatics", "世界泳联主席", 5, 6, "Husain_Al-Musallam.jpg"],
  ["sebastian-coe", "Sebastian Coe", "塞巴斯蒂安·科", "UN", "World Athletics", "世界田联", "Global", "President of World Athletics", "世界田联主席", 9, 6, "Lord_Coe_-_World_Economic_Forum_Annual_Meeting_2012_cropped.jpg"],
  ["salman-bin-ebrahim-al-khalifa", "Salman bin Ebrahim Al Khalifa", "萨勒曼·本·易卜拉欣·阿勒哈利法", "UN", "Asian Football Confederation", "亚足联", "Regional", "President of the AFC", "亚足联主席", 7, 8, "Salman_Al-Khalifa.jpg"],
  ["aleksander-ceferin", "Aleksander Čeferin", "亚历山大·切费林", "UN", "UEFA", "欧足联", "Regional", "President of UEFA", "欧足联主席", 8, 9, "2019_Aleksander_Čeferin_(cropped).jpg"],
  ["neville-trotman", "Neville Trotman", "内维尔·特罗特曼", "UN", "Panam Sports", "泛美体育组织", "Regional", "President of Panam Sports", "泛美体育组织主席", 4, 4],
];

export const LEADERS_PART3 = build([...AFRICA2, ...OCEANIA, ...ORGS]);

// ---- United States: Congress, governors, mayors, former cabinet ----
const US2: Row[] = [
  ["mitch-mcconnell", "Mitch McConnell", "米奇·麦康奈尔", "US", "United States", "美国", "North America", "United States Senator · Kentucky", "美国参议员 · 肯塔基州", 13, 25, "Mitch_McConnell_2016_official_photo_(1)_(cropped).jpg"],
  ["lindsey-graham", "Lindsey Graham", "林赛·格雷厄姆", "US", "United States", "美国", "North America", "United States Senator · South Carolina", "美国参议员 · 南卡罗来纳州", 12, 20, "U.S._Senator_Lindsey_Graham,_Official_Photo,_113th_Congress_(3x4_cropped).jpg"],
  ["rand-paul", "Rand Paul", "兰德·保罗", "US", "United States", "美国", "North America", "United States Senator · Kentucky", "美国参议员 · 肯塔基州", 15, 17, "Rand_Paul_Portrait_(3x4_cropped).jpg"],
  ["josh-hawley", "Josh Hawley", "乔什·霍利", "US", "United States", "美国", "North America", "United States Senator · Missouri", "美国参议员 · 密苏里州", 11, 19, "Josh_Hawley_(cropped)(b).jpg"],
  ["tom-cotton", "Tom Cotton", "汤姆·科顿", "US", "United States", "美国", "North America", "United States Senator · Arkansas", "美国参议员 · 阿肯色州", 10, 16, "Tom_Cotton_official_Senate_photo.jpg"],
  ["susan-collins", "Susan Collins", "苏珊·柯林斯", "US", "United States", "美国", "North America", "United States Senator · Maine", "美国参议员 · 缅因州", 12, 12, "Senator_Susan_Collins_2014_official_portrait.jpg"],
  ["lisa-murkowski", "Lisa Murkowski", "丽莎·穆尔科斯基", "US", "United States", "美国", "North America", "United States Senator · Alaska", "美国参议员 · 阿拉斯加州", 13, 11, "Lisa_Murkowski_official_photo.jpg"],
  ["amy-klobuchar", "Amy Klobuchar", "艾米·克洛布彻", "US", "United States", "美国", "North America", "United States Senator · Minnesota", "美国参议员 · 明尼苏达州", 14, 10, "Amy_Klobuchar,_official_portrait,_113th_Congress.jpg"],
  ["cory-booker", "Cory Booker", "科里·布克", "US", "United States", "美国", "North America", "United States Senator · New Jersey", "美国参议员 · 新泽西州", 15, 12, "Cory_Booker,_official_portrait_(119th_Congress).jpg"],
  ["raphael-warnock", "Raphael Warnock", "拉斐尔·沃诺克", "US", "United States", "美国", "North America", "United States Senator · Georgia", "美国参议员 · 佐治亚州", 16, 10, "Raphael_Warnock_official_photo.jpg"],
  ["jon-ossoff", "Jon Ossoff", "乔恩·奥索夫", "US", "United States", "美国", "North America", "United States Senator · Georgia", "美国参议员 · 佐治亚州", 14, 11, "Jon_Ossoff_Senate_Portrait_2021.jpg"],
  ["mark-kelly", "Mark Kelly", "马克·凯利", "US", "United States", "美国", "North America", "United States Senator · Arizona", "美国参议员 · 亚利桑那州", 15, 10, "Mark_Kelly_Official_Portrait_119th.jpg"],
  ["adam-schiff", "Adam Schiff", "亚当·希夫", "US", "United States", "美国", "North America", "United States Senator · California", "美国参议员 · 加利福尼亚州", 13, 16, "Schiff_Adam_119th_Congress.jpg"],
  ["alex-padilla", "Alex Padilla", "亚历克斯·帕迪利亚", "US", "United States", "美国", "North America", "United States Senator · California", "美国参议员 · 加利福尼亚州", 12, 9, "Alex_Padilla_117th_Congress_portrait.jpg"],
  ["tammy-duckworth", "Tammy Duckworth", "塔米·达克沃斯", "US", "United States", "美国", "North America", "United States Senator · Illinois", "美国参议员 · 伊利诺伊州", 13, 9, "Tammy_Duckworth,_official_portrait,_115th_Congress.jpg"],
  ["dick-durbin", "Dick Durbin", "迪克·德宾", "US", "United States", "美国", "North America", "United States Senator · Illinois", "美国参议员 · 伊利诺伊州", 11, 11, "Dick_Durbin_2022_official_portrait_(cropped).jpg"],
  ["john-fetterman", "John Fetterman", "约翰·费特曼", "US", "United States", "美国", "North America", "United States Senator · Pennsylvania", "美国参议员 · 宾夕法尼亚州", 14, 14, "John_Fetterman_official_portrait.jpg"],
  ["dave-mccormick", "Dave McCormick", "戴夫·麦考密克", "US", "United States", "美国", "North America", "United States Senator · Pennsylvania", "美国参议员 · 宾夕法尼亚州", 10, 12, "McCormick_Portrait_(HR).jpg"],
  ["rick-scott", "Rick Scott", "里克·斯科特", "US", "United States", "美国", "North America", "United States Senator · Florida", "美国参议员 · 佛罗里达州", 11, 15, "Official_Portrait_of_Senator_Rick_Scott_(R-FL).jpg"],
  ["katie-britt", "Katie Britt", "凯蒂·布里特", "US", "United States", "美国", "North America", "United States Senator · Alabama", "美国参议员 · 阿拉巴马州", 9, 10, "Katie_Britt.jpg"],
  ["marsha-blackburn", "Marsha Blackburn", "玛莎·布莱克本", "US", "United States", "美国", "North America", "United States Senator · Tennessee", "美国参议员 · 田纳西州", 10, 13, "Sen._Marsha_Blackburn_(R-TN)_official_headshot_-_116th_Congress.jpg"],
  ["sarah-huckabee-sanders", "Sarah Huckabee Sanders", "莎拉·赫卡比·桑德斯", "US", "United States", "美国", "North America", "Governor of Arkansas", "阿肯色州州长", 12, 16, "Governor_Sarah_Huckabee_Sanders_2026.jpg"],
  ["brian-kemp", "Brian Kemp", "布莱恩·肯普", "US", "United States", "美国", "North America", "Governor of Georgia", "佐治亚州州长", 13, 12, "Brian_Kemp_portrait,_2024_(cropped)_(cropped).jpg"],
  ["henry-mcmaster", "Henry McMaster", "亨利·麦克马斯特", "US", "United States", "美国", "North America", "Governor of South Carolina", "南卡罗来纳州州长", 10, 10, "Governor_Henry_McMaster.jpg"],
  ["bill-lee", "Bill Lee", "比尔·李", "US", "United States", "美国", "North America", "Governor of Tennessee", "田纳西州州长", 11, 11, "Hob_Nob_on_the_State_Line_with_Tennessee_Governor_Bill_Lee,_Bristol_(cropped).2.jpg"],
  ["tate-reeves", "Tate Reeves", "泰特·里夫斯", "US", "United States", "美国", "North America", "Governor of Mississippi", "密西西比州州长", 9, 12, "Gov._Tate_Reeves_Signs_House_Bill_1486_(cropped)_(2).jpg"],
  ["kay-ivey", "Kay Ivey", "凯·艾维", "US", "United States", "美国", "North America", "Governor of Alabama", "阿拉巴马州州长", 10, 10, "Kay_Ivey_(2026).jpg"],
  ["kevin-stitt", "Kevin Stitt", "凯文·斯蒂特", "US", "United States", "美国", "North America", "Governor of Oklahoma", "俄克拉荷马州州长", 9, 12, "Kevin_Stitt_(55103789989)_(cropped).jpg"],
  ["spencer-cox", "Spencer Cox", "斯宾塞·考克斯", "US", "United States", "美国", "North America", "Governor of Utah", "犹他州州长", 10, 9, "Spencer_Cox_-_54856206905_(cropped).jpg"],
  ["brad-little", "Brad Little", "布拉德·利特尔", "US", "United States", "美国", "North America", "Governor of Idaho", "爱达荷州州长", 8, 9, "Brad_Little_official_photo.jpg"],
  ["mark-gordon", "Mark Gordon", "马克·戈登", "US", "United States", "美国", "North America", "Governor of Wyoming", "怀俄明州州长", 8, 8, "Wyoming_Governor_Mark_Gordon_expands_partnership_with_Tunisia_to_enhance_agriculture_and_civil_protection_(4)_(cropped).jpg"],
  ["karen-bass", "Karen Bass", "卡伦·巴斯", "US", "United States", "美国", "North America", "Mayor of Los Angeles", "洛杉矶市长", 10, 12, "Karen_Bass,_2023_(cropped).jpg"],
  ["brandon-johnson", "Brandon Johnson", "布兰登·约翰逊", "US", "United States", "美国", "North America", "Mayor of Chicago", "芝加哥市长", 8, 13, "Brandon_Johnson_2024.jpg"],
  ["muriel-bowser", "Muriel Bowser", "穆丽尔·鲍泽", "US", "United States", "美国", "North America", "Mayor of Washington, D.C.", "华盛顿特区市长", 9, 10, "Mayor_Bowser_Headshot_hi_(cropped)_(cropped).jpg"],
  ["michelle-wu", "Michelle Wu", "米歇尔·吴", "US", "United States", "美国", "North America", "Mayor of Boston", "波士顿市长", 11, 8, "Michelle_Wu_at_Roxbury_Community_College_in_January_2024_(5435592).jpg"],
  ["daniel-lurie", "Daniel Lurie", "丹尼尔·卢里", "US", "United States", "美国", "North America", "Mayor of San Francisco", "旧金山市长", 9, 8, "Daniel_Lurie_Headshot.jpg"],
];

// ---- Latin America / Middle East / Asia: former leaders & opposition ----
const WORLD2: Row[] = [
  ["victoria-villarruel", "Victoria Villarruel", "维多利亚·比利亚鲁埃尔", "AR", "Argentina", "阿根廷", "South America", "Vice President of Argentina", "阿根廷副总统", 11, 13, "Victoria_villarruel_2025_(cropped).jpg"],
  ["jose-antonio-kast", "José Antonio Kast", "何塞·安东尼奥·卡斯特", "CL", "Chile", "智利", "South America", "President-elect of Chile", "智利当选总统", 12, 14, "Retrato_Presidente_José_Antonio_Kast.png"],
  ["keiko-fujimori", "Keiko Fujimori", "藤森惠子", "PE", "Peru", "秘鲁", "South America", "Opposition Leader of Peru", "秘鲁反对派领袖", 10, 14, "Presidenta_Keiko_Fujimori.jpg"],
  ["king-salman", "Salman bin Abdulaziz", "萨勒曼·本·阿卜杜勒-阿齐兹", "SA", "Saudi Arabia", "沙特阿拉伯", "Asia", "King of Saudi Arabia", "沙特阿拉伯国王", 12, 14, "Salman_of_Saudi_Arabia_-_2020_(49563590728)_(cropped).jpg"],
  ["mohammed-bin-rashid", "Mohammed bin Rashid Al Maktoum", "穆罕默德·本·拉希德·阿勒马克图姆", "AE", "United Arab Emirates", "阿联酋", "Asia", "Prime Minister of the UAE", "阿联酋总理", 11, 9, "Mohammed_bin_Rashid_Al_Maktoum_(15-02-2021).jpg"],
  ["hsiao-bi-khim", "Hsiao Bi-khim", "萧美琴", "TW", "Republic of China", "中华民国", "Asia", "Vice Head of state · Republic of China", "中华民国副元首", 12, 10, "蕭美琴副總統_1.jpg"],
  ["han-kuo-yu", "Han Kuo-yu", "韩国瑜", "TW", "Republic of China", "中华民国", "Asia", "President of the Legislative Yuan", "立法院院长", 11, 14, "立法院長韓國瑜.jpg"],
  ["sara-duterte", "Sara Duterte", "莎拉·杜特尔特", "PH", "Philippines", "菲律宾", "Asia", "Vice President of the Philippines", "菲律宾副总统", 11, 14, "Vice_President_Sara_Z._Duterte_(6x9_cropped).jpg"],
  ["gibran-rakabuming", "Gibran Rakabuming Raka", "吉布兰·拉卡布明·拉卡", "ID", "Indonesia", "印度尼西亚", "Asia", "Vice President of Indonesia", "印度尼西亚副总统", 9, 12, "Gibran_Rakabuming_2024_official_portrait.jpg"],
  ["tharman-shanmugaratnam", "Tharman Shanmugaratnam", "尚达曼", "SG", "Singapore", "新加坡", "Asia", "President of Singapore", "新加坡总统", 14, 6, "Tharman_Shanmugaratnam_Official_photo_2023.tif"],
  ["min-aung-hlaing", "Min Aung Hlaing", "敏昂莱", "MM", "Myanmar", "缅甸", "Asia", "Leader of Myanmar", "缅甸领导人", 4, 19, "President_Min_Aung_Hlaing_2026_(cropped).jpg"],
  ["christine-lagarde", "Christine Lagarde", "克里斯蒂娜·拉加德", "EU", "European Union", "欧盟", "Regional", "President of the European Central Bank", "欧洲央行行长", 12, 9, "Lagarde_ECB_Portrait_2019.jpg"],
  ["matteo-salvini", "Matteo Salvini", "马泰奥·萨尔维尼", "IT", "Italy", "意大利", "Europe", "Deputy Prime Minister of Italy", "意大利副总理", 9, 14, "Matteo_Salvini_2025_(cropped).jpg"],
  ["jaroslaw-kaczynski", "Jarosław Kaczyński", "雅罗斯瓦夫·卡钦斯基", "PL", "Poland", "波兰", "Europe", "Leader of Law and Justice", "法律与公正党领袖", 10, 16, "Jarosław_Kaczyński,_wicepremier_(cropped).png"],
  ["rafal-trzaskowski", "Rafał Trzaskowski", "拉法乌·特扎斯科夫斯基", "PL", "Poland", "波兰", "Europe", "Mayor of Warsaw", "华沙市长", 10, 10, "EPP_Congress_Bucharest_-_Day_1_IMG_8903_(53571547784)_(cropped).jpg"],
  ["radoslaw-sikorski", "Radosław Sikorski", "拉多斯瓦夫·西科尔斯基", "PL", "Poland", "波兰", "Europe", "Foreign Minister of Poland", "波兰外交部长", 9, 9, "Min._Radosław_Sikorski_2024_(3x4_cropped).jpg"],
  ["peter-magyar", "Péter Magyar", "彼得·马扎尔", "HU", "Hungary", "匈牙利", "Europe", "Leader of the Tisza Party", "蒂萨党领袖", 9, 10, "Péter_Magyar_at_EC,_May_2026.jpg"],
  ["maros-sefcovic", "Maroš Šefčovič", "马罗什·谢夫乔维奇", "EU", "European Union", "欧盟", "Regional", "European Commissioner for Trade", "欧盟贸易委员", 8, 7, "Šefčovič_EC_Portrait_2024.jpg"],
  ["valdis-dombrovskis", "Valdis Dombrovskis", "瓦尔迪斯·东布罗夫斯基斯", "EU", "European Union", "欧盟", "Regional", "European Commissioner for Economy", "欧盟经济委员", 8, 7, "Dombrovskis_EC_Portrait_2024.jpg"],
  ["nadia-calvino", "Nadia Calviño", "纳迪娅·卡尔维尼奥", "EU", "European Union", "欧盟", "Regional", "President of the European Investment Bank", "欧洲投资银行行长", 8, 6, "Nadia_Calviño_2023_(cropped).jpg"],
];

export const LEADERS_PART4 = build([...US2, ...WORLD2]);


// ---- Leaders present in the Muse v74 board but missing from this roster ----
// Added 2026-12-06 so the homepage first screen can match the Muse version
// card for card. António José Seguro won the Jan 2026 Portuguese
// presidential election; András Baka / Albulena Haxhiu are the best
// matches for the two truncated names in the Muse screenshots ("András B…",
// "Abulena…") — flag if Li says otherwise.
const MUSE_EXTRA: Row[] = [
  ["hibatullah-akhundzada", "Hibatullah Akhundzada", "海巴图拉·阿洪扎达", "AF", "Afghanistan", "阿富汗", "Asia", "Supreme Leader of Afghanistan", "阿富汗最高领导人", 12, 14],
  ["sergio-mattarella", "Sergio Mattarella", "塞尔焦·马塔雷拉", "IT", "Italy", "意大利", "Europe", "President of Italy", "意大利总统", 14, 10, "Sergio_Mattarella_Presidente_della_Repubblica_Italiana.jpg"],
  ["frederik-x", "Frederik X", "弗雷德里克十世", "DK", "Denmark", "丹麦", "Europe", "King of Denmark", "丹麦国王", 13, 9, "King_Frederik_X_in_2025.jpg"],
  ["haakon-norway", "Haakon", "哈康", "NO", "Norway", "挪威", "Europe", "Crown Prince of Norway", "挪威王储", 11, 8, "Crown Prince Haakon of Norway 2012-03-26 001.jpg"],
  ["philippe-belgium", "Philippe", "菲利普", "BE", "Belgium", "比利时", "Europe", "King of the Belgians", "比利时国王", 12, 9, "King_Philippe_of_Belgium_(January_2025).jpg"],
  ["konstantinos-tasoulas", "Konstantinos Tasoulas", "康斯坦丁诺斯·塔苏拉斯", "GR", "Greece", "希腊", "Europe", "President of Greece", "希腊总统", 10, 8, "Konstantinos_Tasoulas_in_2025.jpg"],
  ["gordana-siljanovska-davkova", "Gordana Siljanovska-Davkova", "戈尔达娜·西莉娅诺夫斯卡-达夫科娃", "MK", "North Macedonia", "北马其顿", "Europe", "President of North Macedonia", "北马其顿总统", 10, 9, "Gordana_Siljanovska-Davkova_(2025-05-15).jpg"],
  ["iliana-iotova", "Iliana Iotova", "伊利亚娜·约托娃", "BG", "Bulgaria", "保加利亚", "Europe", "Vice President of Bulgaria", "保加利亚副总统", 9, 8, "President_Iliyana_Yotova_(3x4_cropped).jpg"],
  ["italo-righi", "Italo Righi", "伊塔洛·里吉", "SM", "San Marino", "圣马力诺", "Europe", "Captain Regent of San Marino", "圣马力诺执政官", 8, 7, "Italo_Righi.jpg"],
  ["vahagn-khachaturyan", "Vahagn Khachaturyan", "瓦哈根·哈恰图良", "AM", "Armenia", "亚美尼亚", "Asia", "President of Armenia", "亚美尼亚总统", 9, 8, "President_of_the_RA_Vahagn_Khachaturyan.jpg"],
  ["jose-maria-neves", "José Maria Neves", "若泽·马里亚·内韦斯", "CV", "Cape Verde", "佛得角", "Africa", "President of Cape Verde", "佛得角总统", 9, 7, "José_Maria_Neves,_2023.jpg"],
  ["albulena-haxhiu", "Albulena Haxhiu", "阿尔布莱娜·哈克希乌", "XK", "Kosovo", "科索沃", "Europe", "Minister of Justice of Kosovo", "科索沃司法部长", 8, 7, "Albulena_Haxhiu.png"],
  ["antonio-jose-seguro", "António José Seguro", "安东尼奥·若泽·塞古罗", "PT", "Portugal", "葡萄牙", "Europe", "President of Portugal", "葡萄牙总统", 13, 10, "21.04.2026_-_Reunião_privada_com_o_Presidente_da_República_Portuguesa,_António_José_Seguro_-_55222243703_(cropped_3x4).png"],
];

// ---- Final assembled roster (deduped by slug; names deduped too) ----
const _all = [...LEADERS_PART1, ...LEADERS_PART2, ...LEADERS_PART3, ...LEADERS_PART4, ...build(MUSE_EXTRA)];
const _seenSlug = new Set<string>();
const _seenName = new Set<string>();
export const LEADERS: Leader[] = _all.filter((l) => {
  const nameKey = l.nameEn.toLowerCase();
  if (_seenSlug.has(l.slug) || _seenName.has(nameKey)) return false;
  _seenSlug.add(l.slug);
  _seenName.add(nameKey);
  return true;
});

export const PINNED_SLUGS = [
  "donald-trump",
  "jd-vance",
  "elizabeth-warren",
  "ron-desantis",
  "gavin-newsom",
  "zohran-mamdani",
];

export function getLeader(slug: string): Leader | undefined {
  return LEADERS.find((l) => l.slug === slug);
}

export const MUSE_ORDER = [
  "donald-trump", "jd-vance", "elizabeth-warren", "ron-desantis", "gavin-newsom", "zohran-mamdani",
  "xi-jinping", "li-qiang", "hibatullah-akhundzada", "sergio-mattarella",
  "frederik-x", "hakainde-hichilema", "netumbo-nandi-ndaitwah", "willem-alexander", "haakon-norway",
  "philippe-belgium", "droupadi-murmu", "antonio-jose-seguro", "konstantinos-tasoulas", "gordana-siljanovska-davkova",
  "alexander-van-der-bellen", "frank-walter-steinmeier", "prabowo-subianto", "iliana-iotova", "keiko-fujimori",
  "serdar-berdimuhamedow", "italo-righi", "vahagn-khachaturyan", "andras-baka", "bola-tinubu",
  "jose-maria-neves", "isaac-herzog", "ferdinand-marcos-jr", "albulena-haxhiu", "mahmoud-abbas",
  "lee-jae-myung", "zoran-milanovic", "luis-abinader", "king-salman", "recep-tayyip-erdogan",
];

// Date a leader was added to the directory (ISO date). Only leaders
// added AFTER the launch batch are listed here; everyone else defaults
// to the launch date 2026-12-05. Used by the Default sort's "Newest"
// option (new-to-old). When a new leader is added, add their slug here
// with the add date so they surface at the top of Newest.
const ADDED_AT: Record<string, string> = {
  "ilhan-omar": "2026-12-06",
  "wang-xinwei": "2026-12-07",
  "han-seong-sook": "2026-12-08",
  "cho-jeong-sik": "2026-12-08",
  "kim-min-seok": "2026-12-08",
  "jang-dong-hyuk": "2026-12-08",
  "lee-hyoung-il": "2026-12-08",
  "kang-shin-chul": "2026-12-08",
  "cho-hyun": "2026-12-08",
  "chung-dong-young": "2026-12-08",
  "kim-young-hoon": "2026-12-08",
  "kang-hoon-sik": "2026-12-08",
  "oh-se-hoon": "2026-12-08",
  "chun-jae-soo": "2026-12-08",
  "park-chan-dae": "2026-12-08",
  "choo-mi-ae": "2026-12-08",
  "choo-kyung-ho": "2026-12-08",
  "minoru-kihara": "2026-12-08",
  "toshimitsu-motegi": "2026-12-08",
  "shinjiro-koizumi": "2026-12-08",
  "satsuki-katayama": "2026-12-08",
  "hisayuki-fujii": "2026-12-08",
  "mitsunari-okamoto": "2026-12-08",
  "hirofumi-yoshimura": "2026-12-08",
  "yuichiro-tamaki": "2026-12-08",
  "tomoko-tamura": "2026-12-08",
  "mizuho-fukushima": "2026-12-08",
  "taro-aso": "2026-12-08",
  "yuriko-koike": "2026-12-08",
  "hideaki-omura": "2026-12-08",
  "cheng-li-chiun": "2026-12-08",
  "lin-chia-lung": "2026-12-08",
  "wellington-koo": "2026-12-08",
  "chuang-tsui-yun": "2026-12-08",
  "liu-shyh-fang": "2026-12-08",
  "chiang-wan-an": "2026-12-08",
  "hou-yu-ih": "2026-12-08",
  "lu-shiow-yen": "2026-12-08",
  "chen-chi-mai": "2026-12-08",
  "huang-wei-che": "2026-12-08",
  "chang-san-cheng": "2026-12-08",
  "cheng-li-wun": "2026-12-08",
  "huang-kuo-chang": "2026-12-08",
  "fu-kun-chi": "2026-12-08",
  "john-lee": "2026-12-08",
  "eric-chan": "2026-12-08",
  "paul-chan": "2026-12-08",
  "paul-lam": "2026-12-08",
  "regina-ip": "2026-12-08",
  "starry-lee": "2026-12-08",
  "chris-tang": "2026-12-08",
  "bernadette-linn": "2026-12-08",
  "tommy-cheung": "2026-12-08",
  "sebastien-lecornu": "2026-12-08",
  "jean-noel-barrot": "2026-12-08",
  "laurent-nunez": "2026-12-08",
  "catherine-vautrin": "2026-12-08",
  "roland-lescure": "2026-12-08",
  "gerald-darmanin": "2026-12-08",
  "bruno-retailleau": "2026-12-08",
  "jordan-bardella": "2026-12-08",
  "gabriel-attal": "2026-12-08",
  "laurent-wauquiez": "2026-12-08",
  "yael-braun-pivet": "2026-12-08",
  "gerard-larcher": "2026-12-08",
  "lars-klingbeil": "2026-12-08",
  "johann-wadephul": "2026-12-08",
  "alexander-dobrindt": "2026-12-08",
  "boris-pistorius": "2026-12-08",
  "alice-weidel": "2026-12-08",
  "tino-chrupalla": "2026-12-08",
  "julia-klockner": "2026-12-08",
  "markus-soder": "2026-12-08",
  "hendrik-wust": "2026-12-08",
  "andy-burnham": "2026-12-08",
  "john-healey": "2026-12-08",
  "ed-miliband": "2026-12-08",
  "yvette-cooper": "2026-12-08",
  "shabana-mahmood": "2026-12-08",
  "wes-streeting": "2026-12-08",
  "louise-haigh": "2026-12-08",
  "angela-rayner": "2026-12-08",
  "kemi-badenoch": "2026-12-08",
  "nigel-farage": "2026-12-08",
  "ed-davey": "2026-12-08",
  "sadiq-khan": "2026-12-08",
  "lindsay-hoyle": "2026-12-08",
  "john-swinney": "2026-12-08",
  "antonio-tajani": "2026-12-08",
  "giancarlo-giorgetti": "2026-12-08",
  "guido-crosetto": "2026-12-08",
  "matteo-piantedosi": "2026-12-08",
  "elly-schlein": "2026-12-08",
  "ignazio-la-russa": "2026-12-08",
  "roberto-gualtieri": "2026-12-08",
  "giuseppe-sala": "2026-12-08",
  "yolanda-diaz": "2026-12-08",
  "maria-jesus-montero": "2026-12-08",
  "jose-manuel-albares": "2026-12-08",
  "margarita-robles": "2026-12-08",
  "fernando-grande-marlaska": "2026-12-08",
  "isabel-diaz-ayuso": "2026-12-08",
  "salvador-illa": "2026-12-08",
  "alberto-nunez-feijoo": "2026-12-08",
  "santiago-abascal": "2026-12-08",
  "jaume-collboni": "2026-12-08",
  "mikhail-mishustin": "2026-12-08",
  "sergey-lavrov": "2026-12-08",
  "andrey-belousov": "2026-12-08",
  "anton-siluanov": "2026-12-08",
  "sergey-sobyanin": "2026-12-08",
  "valentina-matviyenko": "2026-12-08",
  "vyacheslav-volodin": "2026-12-08",
  "dmitry-medvedev": "2026-12-08",
  "serhii-koretskyi": "2026-12-08",
  "denys-shmyhal": "2026-12-08",
  "andriy-sybiha": "2026-12-08",
  "rustem-umerov": "2026-12-08",
  "kyrylo-budanov": "2026-12-08",
  "ruslan-stefanchuk": "2026-12-08",
  "vitali-klitschko": "2026-12-08",
  "wladyslaw-kosiniak-kamysz": "2026-12-08",
  "andrzej-domanski": "2026-12-08",
  "wlodzimierz-czarzasty": "2026-12-08",
  "malgorzata-kidawa-blonska": "2026-12-08",
  "rob-jetten": "2026-12-08",
  "dilan-yesilgoz": "2026-12-08",
  "geert-wilders": "2026-12-08",
  "henri-bontenbal": "2026-12-08",
  "femke-halsema": "2026-12-08",
  "carola-schouten": "2026-12-08",
  "maria-malmer-stenergard": "2026-12-08",
  "pal-jonson": "2026-12-08",
  "elisabeth-svantesson": "2026-12-08",
  "ebba-busch": "2026-12-08",
  "magdalena-andersson": "2026-12-08",
  "jimmie-akesson": "2026-12-08",
  "nooshi-dadgostar": "2026-12-08",
  "andreas-norlen": "2026-12-08",
  "espen-barth-eide": "2026-12-08",
  "sylvi-listhaug": "2026-12-08",
  "trygve-slagsvold-vedum": "2026-12-08",
  "ine-eriksen-soreide": "2026-12-08",
  "lars-lokke-rasmussen": "2026-12-08",
  "troels-lund-poulsen": "2026-12-08",
  "alex-vanopslagh": "2026-12-08",
  "elina-valtonen": "2026-12-08",
  "antti-hakkanen": "2026-12-08",
  "riikka-purra": "2026-12-08",
  "beate-meinl-reisinger": "2026-12-08",
  "herbert-kickl": "2026-12-08",
  "george-gerapetritis": "2026-12-08",
  "nikos-dendias": "2026-12-08",
  "kyriakos-pierrakakis": "2026-12-08",
  "nikos-androulakis": "2026-12-08",
  "paulo-rangel": "2026-12-08",
  "nuno-melo": "2026-12-08",
  "andre-ventura": "2026-12-08",
  "carlos-moedas": "2026-12-08",
  "andrej-babis": "2026-12-08",
  "petr-macinka": "2026-12-08",
  "tomio-okamura": "2026-12-08",
  "milos-vystrcil": "2026-12-08",
  "luca-niculescu": "2026-12-08",
  "ilie-bolojan": "2026-12-08",
  "george-simion": "2026-12-08",
  "anita-orban": "2026-12-08",
  "mihaly-varga": "2026-12-08",
  "gergely-karacsony": "2026-12-08",
  "boyko-borisov": "2026-12-08",
  "vasil-terziev": "2026-12-08",
  "duro-macut": "2026-12-08",
  "marko-duric": "2026-12-08",
  "bratislav-gasic": "2026-12-08",
  "sinisa-mali": "2026-12-08",
  "aleksandar-sapic": "2026-12-08",
  "juraj-blanar": "2026-12-08",
  "robert-kalinak": "2026-12-08",
  "ladislav-kamenicky": "2026-12-08",
  "matus-sutaj-estok": "2026-12-08",
  "michal-simecka": "2026-12-08",
  "janez-jansa": "2026-12-08",
  "natasa-pirc-musar": "2026-12-08",
  "robert-golob": "2026-12-08",
  "kristrun-frostadottir": "2026-12-08",
  "thorgerdur-katrin-gunnarsdottir": "2026-12-08",
  "robert-abela": "2026-12-08",
  "ian-borg": "2026-12-08",
  "nikos-christodoulides": "2026-12-08",
  "constantinos-kombos": "2026-12-08",
  "guy-parmelin": "2026-12-08",
  "ignazio-cassis": "2026-12-08",
  "martin-pfister": "2026-12-08",
  "maxime-prevot": "2026-12-08",
  "philippe-close": "2026-12-08",
  "xavier-bettel": "2026-12-08",
  "yuriko-backes": "2026-12-08",
  "gilles-roth": "2026-12-08",
  "simon-harris": "2026-12-08",
  "mary-lou-mcdonald": "2026-12-08",
  "gordan-grlic-radman": "2026-12-08",
  "ivan-anusic": "2026-12-08",
  "mindaugas-sinkevicius": "2026-12-08",
  "inga-ruginiene": "2026-12-08",
  "kestutis-budrys": "2026-12-08",
  "andris-kulbergs": "2026-12-08",
  "margus-tsahkna": "2026-12-08",
  "milojko-spajic": "2026-12-08",
  "ervin-ibrahimovic": "2026-12-08",
  "dragan-krapovic": "2026-12-08",
  "timco-mucunski": "2026-12-08",
  "borjana-kristo": "2026-12-08",
  "elmedin-konakovic": "2026-12-08",
  "zukan-helez": "2026-12-08",
  "donika-gervalla-schwarz": "2026-12-08",
  "mihai-popsoi": "2026-12-08",
  "anatolie-nosatii": "2026-12-08",
  "irakli-kobakhidze": "2026-12-08",
  "irakli-chikovani": "2026-12-08",
  "ali-asadov": "2026-12-08",
  "jeyhun-bayramov": "2026-12-08",
  "zakir-hasanov": "2026-12-08",
  "ararat-mirzoyan": "2026-12-08",
};
const LAUNCH_DATE = "2026-12-05";
export function addedDate(l: Leader): string {
  return l.addedAt ?? ADDED_AT[l.slug] ?? LAUNCH_DATE;
}

export function boardLeaders(list: Leader[] = LEADERS): Leader[] {
  // Homepage board order = the Muse v74 board order, transcribed from
  // the user's Muse screenshots (first 40 cards). The Muse version's
  // full 380 order is not recorded anywhere, so positions 41+ follow
  // file order. Do NOT re-sort by seed totals: with all live votes at 0,
  // Heat / Positive-share sorts are stable and preserve this order.
  // DB-added leaders are appended after the static roster by the
  // caller (store.allLeaders) and interleave in below like the rest.
  const bySlug = new Map(list.map((l) => [l.slug, l]));
  const ordered = MUSE_ORDER.map((s) => bySlug.get(s)!).filter(Boolean);
  const seen = new Set(ordered.map((l) => l.slug));
  const full = [...ordered, ...list.filter((l) => !seen.has(l.slug))];
  // The pinned US podium (first 6) stays fixed. The rest is interleaved
  // by nationality so the same country never sits next to itself — the
  // roster/file order bunched countries together (Li, 2026-12-06).
  const PINNED = 6;
  // The tail must not start with the podium's country either (the
  // podium ends with a US card, so the tail's first card cannot be US).
  return [...full.slice(0, PINNED), ...interleaveByCountry(full.slice(PINNED), full[PINNED - 1]?.countryEn ?? "")];
}

// Deterministic interleave: always take from the country with the most
// leaders left, never the same country as the previous card. Grouped by
// country NAME (not code) so each organisation (UN, WHO, IAEA, …) counts
// as its own nationality instead of all collapsing into "UN". Within one
// country the original relative order is kept. If only one country is
// left, its cards follow consecutively (unavoidable).
function interleaveByCountry(list: Leader[], firstLast: string): Leader[] {
  const groups = new Map<string, Leader[]>();
  for (const l of list) {
    const g = groups.get(l.countryEn);
    if (g) g.push(l);
    else groups.set(l.countryEn, [l]);
  }
  const out: Leader[] = [];
  let last = firstLast;
  while (groups.size > 0) {
    let best: string | null = null;
    for (const code of groups.keys()) {
      if (code === last) continue;
      if (!best) { best = code; continue; }
      if (groups.get(code)!.length > groups.get(best)!.length) best = code;
    }
    if (!best) best = groups.keys().next().value as string;
    const g = groups.get(best)!;
    out.push(g.shift()!);
    last = best;
    if (g.length === 0) groups.delete(best);
  }
  return out;
}

export function countriesOf(leaders: Leader[]) {
  const map = new Map<string, { code: string; en: string; zh: string; continent: string; count: number }>();
  for (const l of leaders) {
    const key = `${l.countryCode}|${l.countryEn}`;
    const cur = map.get(key);
    if (cur) cur.count += 1;
    else map.set(key, { code: l.countryCode, en: l.countryEn, zh: l.countryZh, continent: l.continent, count: 1 });
  }
  // Countries are listed alphabetically (A-Z by English name) inside
  // each panel section — the roster order they used to appear in looked
  // randomly shuffled (Li, 2026-12-06).
  return [...map.values()].sort((a, b) => a.en.localeCompare(b.en, "en"));
}
