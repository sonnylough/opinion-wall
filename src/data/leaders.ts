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
};

export function gradeOf(l: Leader): "S" | "A" | "B" | "C" {
  const total = l.pros + l.cons;
  if (total === 0) return "C";
  const share = l.pros / total;
  if (share >= 0.8) return "S";
  if (share >= 0.65) return "A";
  if (share >= 0.5) return "B";
  return "C";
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
  if (share >= 0.8) return "S";
  if (share >= 0.65) return "A";
  if (share >= 0.5) return "B";
  return "C";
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
export function displayTitleEn(l: Leader): string {
  const role = l.roleEn;
  const country = l.countryEn;
  if (role.includes(" · ")) return role;
  // EU institution presidencies: the "of X" is the institution, and the
  // office is a head-of-government role (Commission/Council) or a
  // parliamentary office (Parliament) — never "Head of state".
  if (role === "President of the European Commission") return `Head of government · ${country}`;
  if (role === "President of the European Council") return `Head of government · ${country}`;
  if (role === "President of the European Parliament") return `President of the European Parliament · ${country}`;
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
  if (r === "President") return `Head of state · ${country}`;
  if (r === "Prime Minister" || r === "Chancellor" || r === "Premier" || r === "Taoiseach") return `Head of government · ${country}`;
  if (r === "King" || r === "Queen" || r === "Emir" || r === "Sultan" || r === "Emperor" || r === "Supreme Leader") return `Head of state · ${country}`;
  // Governors and mayors keep the role as-is — NO country suffix. The
  // Muse version shows "Governor of Florida" + US flag + state flag,
  // never "Governor of Florida · United States".
  if (r.startsWith("Governor") || r.startsWith("Mayor")) return r;
  return `${r} · ${country}`;
}

const ZH_LABEL: Record<string, string> = {
  "Head of state": "国家元首",
  "Head of government": "政府首脑",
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
  const en = displayTitleEn(l);
  const label = en.slice(0, en.lastIndexOf(" · "));
  const zh = ZH_LABEL[label];
  // Governors/mayors keep their place in the stored zh role
  // ("佛罗里达州州长 · 美国"); unknown labels fall back the same way.
  if (!zh) return `${l.roleZh} · ${l.countryZh}`;
  return `${zh} · ${l.countryZh}`;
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
  // 3) US FEDERAL LEGISLATOR (Senator / Representative) — the state sits
  // after " · " (e.g. "U.S. Representative · Minnesota").
  if (/senator|representative/i.test(role)) {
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
  ["lai-ching-te", "Lai Ching-te", "赖清德", "TW", "Republic of China", "中华民国", "Asia", "Head of state · Republic of China", "国家元首 · 中华民国", 22, 31, "賴清德總統_1.jpg"],
  ["cho-jung-tai", "Cho Jung-tai", "卓荣泰", "TW", "Republic of China", "中华民国", "Asia", "Head of government · Republic of China", "政府首脑 · 中华民国", 9, 14, "卓榮泰院長_2.jpg"],
];

// ---- G20 / major world leaders ----
const WORLD1: Row[] = [
  ["vladimir-putin", "Vladimir Putin", "弗拉基米尔·普京", "RU", "Russia", "俄罗斯", "Europe", "President of Russia", "俄罗斯总统", 52, 71, "Vladimir_Putin_(2026_02_23)_(cropped).jpg"],
  ["volodymyr-zelenskyy", "Volodymyr Zelenskyy", "弗拉基米尔·泽连斯基", "UA", "Ukraine", "乌克兰", "Europe", "President of Ukraine", "乌克兰总统", 68, 29, "Volodymyr_Zelensky_2022_official_portrait_(cropped).jpg"],
  ["emmanuel-macron", "Emmanuel Macron", "埃马纽埃尔·马克龙", "FR", "France", "法国", "Europe", "President of France", "法国总统", 31, 44, "Emmanuel_Macron_2025_(cropped).jpg"],
  ["friedrich-merz", "Friedrich Merz", "弗里德里希·默茨", "DE", "Germany", "德国", "Europe", "Chancellor of Germany", "德国总理", 24, 26, "2024-08-21_Friedrich_Merz_in_Erfurt_2024_STP_3041_by_Stepro_(3x4_cropped).jpg"],
  ["frank-walter-steinmeier", "Frank-Walter Steinmeier", "弗兰克-瓦尔特·施泰因迈尔", "DE", "Germany", "德国", "Europe", "President of Germany", "德国总统", 18, 9, "Frank-Walter_Steinmeier_2026.jpeg"],
  ["keir-starmer", "Keir Starmer", "基尔·斯塔默", "GB", "United Kingdom", "英国", "Europe", "Prime Minister of the United Kingdom", "英国首相", 29, 38, "Prime_Minister_Keir_Starmer_Portrait_(cropped).jpg"],
  ["charles-iii", "Charles III", "查尔斯三世", "GB", "United Kingdom", "英国", "Europe", "King of the United Kingdom", "英国国王", 34, 12, "King_Charles_III_(July_2023).jpg"],
  ["giorgia-meloni", "Giorgia Meloni", "乔治娅·梅洛尼", "IT", "Italy", "意大利", "Europe", "Prime Minister of Italy", "意大利总理", 33, 27, "Giorgia_Meloni_Official_2024_(cropped).jpg"],
  ["pedro-sanchez", "Pedro Sánchez", "佩德罗·桑切斯", "ES", "Spain", "西班牙", "Europe", "Prime Minister of Spain", "西班牙首相", 26, 30, "Pedro_Sánchez_2026_Portrait_(3x4_cropped).jpg"],
  ["narendra-modi", "Narendra Modi", "纳伦德拉·莫迪", "IN", "India", "印度", "Asia", "Prime Minister of India", "印度总理", 71, 33, "The_official_portrait_of_Shri_Narendra_Modi,_the_Prime_Minister_of_the_Republic_of_India.jpg"],
  ["droupadi-murmu", "Droupadi Murmu", "德劳帕迪·穆尔穆", "IN", "India", "印度", "Asia", "President of India", "印度总统", 21, 8, "President_of_India_Droupadi_Murmu_official_portrait_(cropped).jpg"],
  ["luiz-inacio-lula-da-silva", "Luiz Inácio Lula da Silva", "路易斯·伊纳西奥·卢拉·达席尔瓦", "BR", "Brazil", "巴西", "South America", "President of Brazil", "巴西总统", 44, 39, "Foto_oficial_de_Luiz_Inácio_Lula_da_Silva_(mais_estreita).jpg"],
  ["claudia-sheinbaum", "Claudia Sheinbaum", "克劳迪娅·辛鲍姆", "MX", "Mexico", "墨西哥", "North America", "President of Mexico", "墨西哥总统", 38, 21, "Claudia_Sheinbaum_(2025)_(cropped).jpg"],
  ["justin-trudeau", "Justin Trudeau", "贾斯廷·特鲁多", "CA", "Canada", "加拿大", "North America", "Former Prime Minister of Canada", "加拿大前总理", 25, 34, "Prime_Minister_Trudeau's_message_on_Christmas_2023_(0m29s)_(cropped).jpg"],
  ["mark-carney", "Mark Carney", "马克·卡尼", "CA", "Canada", "加拿大", "North America", "Prime Minister of Canada", "加拿大总理", 28, 18, "Mark_Carney_Argentina_v_Spain_19_July_2026-303_(3x4_close_up_cropped).jpg"],
  ["anthony-albanese", "Anthony Albanese", "安东尼·阿尔巴尼斯", "AU", "Australia", "澳大利亚", "Oceania", "Prime Minister of Australia", "澳大利亚总理", 24, 19, "Anthony_Albanese_portrait_(re-crop).jpg"],
  ["christopher-luxon", "Christopher Luxon", "克里斯托弗·卢克森", "NZ", "New Zealand", "新西兰", "Oceania", "Prime Minister of New Zealand", "新西兰总理", 12, 14, "LUXON,_Christopher_-_Botany_(cropped).png"],
  ["sanae-takaichi", "Sanae Takaichi", "高市早苗", "JP", "Japan", "日本", "Asia", "Prime Minister of Japan", "日本首相", 29, 22, "Official_portrait_of_Sanae_Takaichi,_Prime_Minister_of_Japan_(HD).jpg"],
  ["naruhito", "Naruhito", "德仁", "JP", "Japan", "日本", "Asia", "Emperor of Japan", "日本天皇", 31, 6, "Emperor_Naruhito_20250611_(54582524056,_cropped).jpg"],
  ["lee-jae-myung", "Lee Jae-myung", "李在明", "KR", "South Korea", "韩国", "Asia", "President of South Korea", "韩国总统", 34, 26, "President_Lee_Jae_Myung_20260306.jpg"],
  ["prabowo-subianto", "Prabowo Subianto", "普拉博沃·苏比安托", "ID", "Indonesia", "印度尼西亚", "Asia", "President of Indonesia", "印度尼西亚总统", 27, 23, "Prabowo_Subianto_2024_official_portrait.jpg"],
  ["anwar-ibrahim", "Anwar Ibrahim", "安瓦尔·易卜拉欣", "MY", "Malaysia", "马来西亚", "Asia", "Prime Minister of Malaysia", "马来西亚总理", 21, 16, "Anwar_Ibrahim_in_June_2026.jpg"],
  ["lawrence-wong", "Lawrence Wong", "黄循财", "SG", "Singapore", "新加坡", "Asia", "Prime Minister of Singapore", "新加坡总理", 19, 9, "Prime_Minister_of_Singapore_Lawrence_Wong_250530-D-PM193-4275_(2025).jpg"],
  ["ferdinand-marcos-jr", "Ferdinand Marcos Jr.", "小费迪南德·马科斯", "PH", "Philippines", "菲律宾", "Asia", "President of the Philippines", "菲律宾总统", 17, 24, "Portrait_of_President_Ferdinand_R._Marcos,_Jr_(cropped2).jpg"],
  ["to-lam", "Tô Lâm", "苏林", "VN", "Vietnam", "越南", "Asia", "General Secretary of Vietnam", "越南共产党总书记", 15, 12, "Tô_Lâm_20260519_(cropped).jpg"],
  ["anutin-charnvirakul", "Anutin Charnvirakul", "阿努廷·查恩维拉库尔", "TH", "Thailand", "泰国", "Asia", "Prime Minister of Thailand", "泰国总理", 11, 13, "Anutin_Charnvirakul_September_2026_(cropped).jpg"],
  ["recep-tayyip-erdogan", "Recep Tayyip Erdoğan", "雷杰普·塔伊普·埃尔多安", "TR", "Turkey", "土耳其", "Asia", "President of Turkey", "土耳其总统", 36, 41, "Turkish_President_Recep_Tayyip_Erdoğan_in_January_2024_(cropped).jpg"],
  ["benjamin-netanyahu", "Benjamin Netanyahu", "本雅明·内塔尼亚胡", "IL", "Israel", "以色列", "Asia", "Prime Minister of Israel", "以色列总理", 24, 47, "Benjamin_Netanyahu,_February_2023_(cropped)(b).jpg"],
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
  ["viktor-orban", "Viktor Orbán", "维克托·欧尔班", "HU", "Hungary", "匈牙利", "Europe", "Prime Minister of Hungary", "匈牙利总理", 21, 23, "Viktor_Orbán_8_de_Febrero_(3x4_cropped).jpg"],
  ["dick-schoof", "Dick Schoof", "迪克·斯霍夫", "NL", "Netherlands", "荷兰", "Europe", "Prime Minister of the Netherlands", "荷兰首相", 11, 13, "Dick_Schoof_in_2025.jpg"],
  ["willem-alexander", "Willem-Alexander", "威廉-亚历山大", "NL", "Netherlands", "荷兰", "Europe", "King of the Netherlands", "荷兰国王", 16, 7, "King_Willem-Alexander_2025.jpg"],
  ["ulf-kristersson", "Ulf Kristersson", "乌尔夫·克里斯特松", "SE", "Sweden", "瑞典", "Europe", "Prime Minister of Sweden", "瑞典首相", 10, 12, "Ulf_Kristersson_June_2025_(cropped2).jpg"],
  ["jonas-gahr-store", "Jonas Gahr Støre", "约纳斯·加尔·斯特勒", "NO", "Norway", "挪威", "Europe", "Prime Minister of Norway", "挪威首相", 13, 10, "Jonas_Gahr_Støre_under_åpningen_av_det_nye_regjeringskvartalet_130426_(cropped).jpg"],
  ["mette-frederiksen", "Mette Frederiksen", "梅特·弗雷德里克森", "DK", "Denmark", "丹麦", "Europe", "Prime Minister of Denmark", "丹麦首相", 14, 11, "Mette_Frederiksen_by_Christian_Ursilva_(2026).jpg"],
  ["alexander-stubb", "Alexander Stubb", "亚历山大·斯图布", "FI", "Finland", "芬兰", "Europe", "President of Finland", "芬兰总统", 12, 8, "Finnish_President_Alexander_Stubb_arrives_to_the_South_Portico_of_the_White_House_for_a_meeting_with_President_Donald_Trump_(54732037329)_(cropped_2).jpg"],
  ["petteri-orpo", "Petteri Orpo", "彼得里·奥尔波", "FI", "Finland", "芬兰", "Europe", "Prime Minister of Finland", "芬兰总理", 9, 10, "Petteri-Orpo-01_(cropped).jpg"],
  ["karl-nehammer", "Karl Nehammer", "卡尔·内哈默", "AT", "Austria", "奥地利", "Europe", "Former Chancellor of Austria", "奥地利前总理", 8, 11, "Karl_Nehammer_-_Buch_Wien_2025_(cropped).JPG"],
  ["christian-stocker", "Christian Stocker", "克里斯蒂安·施托克", "AT", "Austria", "奥地利", "Europe", "Chancellor of Austria", "奥地利总理", 7, 9, "Christian_Stocker.jpg"],
  ["alexander-van-der-bellen", "Alexander Van der Bellen", "亚历山大·范德贝伦", "AT", "Austria", "奥地利", "Europe", "President of Austria", "奥地利总统", 13, 6, "Am_23._September_2025_nahm_Außenministerin_Beate_Meinl-Reisinger_gemeinsam_mit_Bundespräsident_Alexander_Van_der_Bellen_(M)_und_Bundeskanzler_Christian_Stocker_(L)_(54813003241)_(cropped).jpg"],
  ["karin-keller-sutter", "Karin Keller-Sutter", "卡琳·凯勒-祖特尔", "CH", "Switzerland", "瑞士", "Europe", "President of Switzerland", "瑞士总统", 11, 7, "Karin_Keller-Sutter_(2026)_(cropped).jpg"],
  ["bart-de-wever", "Bart De Wever", "巴尔特·德韦弗", "BE", "Belgium", "比利时", "Europe", "Prime Minister of Belgium", "比利时首相", 9, 10, "Bart_De_Wever,_2025.06.26_(02).jpg"],
  ["luc-frieden", "Luc Frieden", "吕克·弗里登", "LU", "Luxembourg", "卢森堡", "Europe", "Prime Minister of Luxembourg", "卢森堡首相", 7, 5],
  ["micheal-martin", "Micheál Martin", "米歇尔·马丁", "IE", "Ireland", "爱尔兰", "Europe", "Taoiseach of Ireland", "爱尔兰总理", 11, 9, "Official_Photograph_of_Taoiseach_Micheál_Martin_(cropped).jpg"],
  ["kyriakos-mitsotakis", "Kyriakos Mitsotakis", "基里亚科斯·米佐塔基斯", "GR", "Greece", "希腊", "Europe", "Prime Minister of Greece", "希腊总理", 12, 14, "Kyriakos_Mitsotakis_2026.jpg"],
  ["luis-montenegro", "Luís Montenegro", "路易斯·蒙特内格罗", "PT", "Portugal", "葡萄牙", "Europe", "Prime Minister of Portugal", "葡萄牙总理", 9, 11, "Luís_Montenegro,_2025.06.26_(01)_(cropped).jpg"],
  ["marcelo-rebelo-de-sousa", "Marcelo Rebelo de Sousa", "马塞洛·雷贝洛·德索萨", "PT", "Portugal", "葡萄牙", "Europe", "President of Portugal", "葡萄牙总统", 12, 8, "Marcelo_Rebelo_de_Sousa_(Web_Summit).jpg"],
  ["petr-pavel", "Petr Pavel", "彼得·帕维尔", "CZ", "Czech Republic", "捷克", "Europe", "President of Czechia", "捷克总统", 13, 9, "Petr_Pavel.jpg"],
  ["peter-pellegrini", "Peter Pellegrini", "彼得·佩莱格里尼", "SK", "Slovakia", "斯洛伐克", "Europe", "President of Slovakia", "斯洛伐克总统", 8, 10, "Peter_Pellegrini,_2024_(cropped).jpg"],
  ["robert-fico", "Robert Fico", "罗贝尔特·菲佐", "SK", "Slovakia", "斯洛伐克", "Europe", "Prime Minister of Slovakia", "斯洛伐克总理", 9, 14, "Robert_Fico_in_2026.02.11_(P-068857-00-12)_(cropped).jpg"],
  ["nikusor-dan", "Nicușor Dan", "尼库绍尔·丹", "RO", "Romania", "罗马尼亚", "Europe", "President of Romania", "罗马尼亚总统", 11, 9, "Nicusor_Dan_in_2026.jpg"],
  ["aleksandar-vucic", "Aleksandar Vučić", "亚历山大·武契奇", "RS", "Serbia", "塞尔维亚", "Europe", "President of Serbia", "塞尔维亚总统", 12, 16, "Aleksandar_Vučić_2025_(cropped).jpg"],
  ["edirama", "Edi Rama", "埃迪·拉马", "AL", "Albania", "阿尔巴尼亚", "Europe", "Prime Minister of Albania", "阿尔巴尼亚总理", 10, 9, "Edi_Rama_2026_(cropped).jpg"],
  ["zoran-milanovic", "Zoran Milanović", "佐兰·米拉诺维奇", "HR", "Croatia", "克罗地亚", "Europe", "President of Croatia", "克罗地亚总统", 9, 10, "Službena_fotografija_predsjednika_Republike_Hrvatske_Zorana_Milanovića_(cropped).jpg"],
  ["andrej-plenkovic", "Andrej Plenković", "安德烈·普连科维奇", "HR", "Croatia", "克罗地亚", "Europe", "Prime Minister of Croatia", "克罗地亚总理", 8, 11, "Andrej_Plenković.jpg"],
  ["milorad-dodik", "Milorad Dodik", "米洛拉德·多迪克", "BA", "Bosnia and Herzegovina", "波斯尼亚和黑塞哥维那", "Europe", "President of Republika Srpska", "塞族共和国总统", 5, 12, "Milorad_Dodik_2026_(cropped).jpg"],
  ["albin-kurti", "Albin Kurti", "阿尔宾·库尔蒂", "XK", "Kosovo", "科索沃", "Europe", "Prime Minister of Kosovo", "科索沃总理", 8, 9, "Albin_Kurti_2026_(cropped).jpg"],
  ["vjosa-osmani", "Vjosa Osmani", "维约萨·奥斯马尼", "XK", "Kosovo", "科索沃", "Europe", "President of Kosovo", "科索沃总统", 9, 7, "Vjosa_Osmani_portrait_(3x4_cropped).jpg"],
  ["maia-sandu", "Maia Sandu", "玛雅·桑杜", "MD", "Moldova", "摩尔多瓦", "Europe", "President of Moldova", "摩尔多瓦总统", 12, 10, "Maia_Sandu,_September_2025_(cropped).jpg"],
  ["salome-zourabichvili", "Salome Zourabichvili", "萨洛梅·祖拉比什维利", "GE", "Georgia", "格鲁吉亚", "Europe", "Former President of Georgia", "格鲁吉亚前总统", 9, 11, "Salome_Zourabichvili_in_2024_(cropped).jpg"],
  ["mikheil-kavelashvili", "Mikheil Kavelashvili", "米哈伊尔·卡韦拉什维利", "GE", "Georgia", "格鲁吉亚", "Europe", "President of Georgia", "格鲁吉亚总统", 6, 12, "Mikheil_Kavelashvili_-_President_of_Georgia.jpg"],
  ["ilham-aliyev", "Ilham Aliyev", "伊利哈姆·阿利耶夫", "AZ", "Azerbaijan", "阿塞拜疆", "Asia", "President of Azerbaijan", "阿塞拜疆总统", 10, 13, "Ilham_Aliyev,_December_2025_(cropped).jpg"],
  ["nikol-pashinyan", "Nikol Pashinyan", "尼科尔·帕希尼扬", "AM", "Armenia", "亚美尼亚", "Asia", "Prime Minister of Armenia", "亚美尼亚总理", 9, 11, "Kätlemine_Armeenia_peaminister_Pashinyan'iga_(552477480461).jpg"],
  ["gitanas-nauseda", "Gitanas Nausėda", "吉塔纳斯·瑙塞达", "LT", "Lithuania", "立陶宛", "Europe", "President of Lithuania", "立陶宛总统", 8, 6, "Prime_Minister_Petteri_Orpo_and_President_of_Lithuania_Gitanas_Nausėda_met_in_Helsinki_2_September.jpg"],
  ["edgars-rinkevics", "Edgars Rinkēvičs", "埃德加斯·林克维奇斯", "LV", "Latvia", "拉脱维亚", "Europe", "President of Latvia", "拉脱维亚总统", 7, 5, "Edgars_Rinkēvičs_in_2026.jpg"],
  ["alar-karis", "Alar Karis", "阿拉尔·卡里斯", "EE", "Estonia", "爱沙尼亚", "Europe", "President of Estonia", "爱沙尼亚总统", 8, 5, "Alar_Karis,_February_18,_2026_(cropped).jpg"],
  ["kristen-michal", "Kristen Michal", "克里斯滕·米哈尔", "EE", "Estonia", "爱沙尼亚", "Europe", "Prime Minister of Estonia", "爱沙尼亚总理", 6, 7, "Kristen_Michal_in_2026.jpg"],
  ["nikolai-denkov", "Nikolay Denkov", "尼古拉·登科夫", "BG", "Bulgaria", "保加利亚", "Europe", "Former Prime Minister of Bulgaria", "保加利亚前总理", 6, 8, "Nikolai_Denkov_official_portrait.jpg"],
  ["rosen-zhelyazkov", "Rosen Zhelyazkov", "罗森·热利亚兹科夫", "BG", "Bulgaria", "保加利亚", "Europe", "Prime Minister of Bulgaria", "保加利亚总理", 6, 8],
  ["rumen-radev", "Rumen Radev", "鲁门·拉德夫", "BG", "Bulgaria", "保加利亚", "Europe", "President of Bulgaria", "保加利亚总统", 9, 10, "Official_portrait_of_Rumen_Radev_(2026)_(cropped).jpg"],
  ["zoran-zaev", "Zoran Zaev", "佐兰·扎埃夫", "MK", "North Macedonia", "北马其顿", "Europe", "Former Prime Minister of North Macedonia", "北马其顿前总理", 5, 8, "Zoran_Zaev_official_portrait_2020_(cropped).jpg"],
  ["hristijan-mickoski", "Hristijan Mickoski", "赫里斯蒂扬·米茨科斯基", "MK", "North Macedonia", "北马其顿", "Europe", "Prime Minister of North Macedonia", "北马其顿总理", 6, 8, "Hristijan_Mickoski_official_portrait_2024_(cropped).jpg"],
  ["jakov-milovic", "Jakov Milović", "雅科夫·米洛维奇", "ME", "Montenegro", "黑山", "Europe", "President of Montenegro", "黑山总统", 6, 7],
];

// ---- Asia ----
const ASIA: Row[] = [
  ["kim-jong-un", "Kim Jong Un", "金正恩", "KP", "North Korea", "朝鲜", "Asia", "Supreme Leader of North Korea", "朝鲜最高领导人", 9, 31, "Kim_Jong-un_and_Vladimir_Putin_(2023-09-13)_12_(cropped_2).jpg"],
  ["tsai-ing-wen", "Tsai Ing-wen", "蔡英文", "TW", "Republic of China", "中华民国", "Asia", "Former Head of state · Republic of China", "中华民国前国家元首", 18, 22, "Tsai_Ing-wen_2016_MOFA_Portrait.png"],
  ["ma-ying-jeou", "Ma Ying-jeou", "马英九", "TW", "Republic of China", "中华民国", "Asia", "Former Head of state · Republic of China", "中华民国前国家元首", 12, 19, "Ma_Ying-jeou_MOFA_Presidential_Portrait_2008.png"],
  ["wang-huning", "Wang Huning", "王沪宁", "CN", "China PR", "中华人民共和国", "Asia", "Chairman of the CPPCC", "全国政协主席", 12, 9, "Wang_Huning_2024.jpg"],
  ["zhao-leji", "Zhao Leji", "赵乐际", "CN", "China PR", "中华人民共和国", "Asia", "Chairman of the NPC Standing Committee", "全国人大常委会委员长", 11, 8, "Zhao_Leji_meets_Keir_Starmer_Jan_2026.jpg"],
  ["cai-qi", "Cai Qi", "蔡奇", "CN", "China PR", "中华人民共和国", "Asia", "Member of the Politburo Standing Committee", "中央政治局常委", 10, 7, "2025年蔡奇书记.jpg"],
  ["ding-xuexiang", "Ding Xuexiang", "丁薛祥", "CN", "China PR", "中华人民共和国", "Asia", "Vice Premier of China PR", "国务院副总理", 9, 6, "Ding_Xuexiang_EU_2024_(cropped).jpg"],
  ["li-xi", "Li Xi", "李希", "CN", "China PR", "中华人民共和国", "Asia", "Secretary of the Central Commission for Discipline Inspection", "中央纪委书记", 9, 7, "Li_Xi_(cropped)_(2025)_01.jpg"],
  ["hamad-bin-isa", "Hamad bin Isa Al Khalifa", "哈马德·本·伊萨·阿勒哈利法", "BH", "Bahrain", "巴林", "Asia", "King of Bahrain", "巴林国王", 7, 9, "Bilateral_Meeting_with_King_Hamad_bin_Isa_Al_Khalifa_-_54551307222_(cropped).jpg"],
  ["tamim-bin-hamad", "Tamim bin Hamad Al Thani", "塔米姆·本·哈马德·阿勒萨尼", "QA", "Qatar", "卡塔尔", "Asia", "Emir of Qatar", "卡塔尔埃米尔", 10, 9, "Emir_of_Qatar_on_February_19,_2025_(cropped).jpg"],
  ["haitham-bin-tariq", "Haitham bin Tariq", "海赛姆·本·塔里克", "OM", "Oman", "阿曼", "Asia", "Sultan of Oman", "阿曼苏丹", 8, 5, "Sultan_Haitham_bin_Tariq_(cropped).jpg"],
  ["abdullah-ii", "Abdullah II", "阿卜杜拉二世", "JO", "Jordan", "约旦", "Asia", "King of Jordan", "约旦国王", 11, 10, "Abdullah_II_portrait_crop_3_at_10_Downing_Street_June_2025.jpg"],
  ["bashar-al-assad", "Bashar al-Assad", "巴沙尔·阿萨德", "SY", "Syria", "叙利亚", "Asia", "Former President of Syria", "叙利亚前总统", 5, 28, "Bashar_al-Assad_in_May_2024_(cropped).png"],
  ["ahmed-al-sharaa", "Ahmed al-Sharaa", "艾哈迈德·沙拉", "SY", "Syria", "叙利亚", "Asia", "President of Syria", "叙利亚总统", 8, 15, "Ahmed_al-Sharaa,_President_of_Syria,_in_March_2026.jpg"],
  ["masoud-pezeshkian", "Masoud Pezeshkian", "马苏德·佩泽什基安", "IR", "Iran", "伊朗", "Asia", "President of Iran", "伊朗总统", 12, 18, "Masoud_Pezeshkian_2025_(cropped).jpg"],
  ["ali-khamenei", "Ali Khamenei", "阿里·哈梅内伊", "IR", "Iran", "伊朗", "Asia", "Supreme Leader of Iran", "伊朗最高领袖", 8, 26, "Ali_Khamenei_Nowruz_message_official_portrait_1397_02_(3_x_4_cropped).jpg"],
  ["kassym-jomart-tokayev", "Kassym-Jomart Tokayev", "卡瑟姆若马尔特·托卡耶夫", "KZ", "Kazakhstan", "哈萨克斯坦", "Asia", "President of Kazakhstan", "哈萨克斯坦总统", 10, 11, "President_Masato_Kanda_meets_with_Kazakhstan_President_Kassym-Jomart_Tokayev_(cropped).jpg"],
  ["shavkat-mirziyoyev", "Shavkat Mirziyoyev", "沙夫卡特·米尔济约耶夫", "UZ", "Uzbekistan", "乌兹别克斯坦", "Asia", "President of Uzbekistan", "乌兹别克斯坦总统", 9, 8, "Vladimir_Putin_and_Shavkat_Mirziyoyev_(2025-05-09)_(Shavkat_Mirziyoyev_1).jpg"],
  ["emomali-rahmon", "Emomali Rahmon", "埃莫马利·拉赫蒙", "TJ", "Tajikistan", "塔吉克斯坦", "Asia", "President of Tajikistan", "塔吉克斯坦总统", 7, 10, "Emomali_Rahmon_in_2026.jpg"],
  ["sadyr-japarov", "Sadyr Japarov", "萨德尔·扎帕罗夫", "KG", "Kyrgyzstan", "吉尔吉斯斯坦", "Asia", "President of Kyrgyzstan", "吉尔吉斯斯坦总统", 8, 9, "Sadyr_Japarov_(2024_Victory_Day,_cropped).jpg"],
  ["serdar-berdimuhamedow", "Serdar Berdimuhamedow", "谢尔达尔·别尔德穆哈梅多夫", "TM", "Turkmenistan", "土库曼斯坦", "Asia", "President of Turkmenistan", "土库曼斯坦总统", 6, 9, "Serdar_Berdimuhamedov_on_December_20,_2025_(cropped).jpg"],
  ["sheikh-hasina", "Sheikh Hasina", "谢赫·哈西娜", "BD", "Bangladesh", "孟加拉国", "Asia", "Former Prime Minister of Bangladesh", "孟加拉国前总理", 9, 16, "Sheikh_Hasina_meets_Editors'_Guild_Bangladesh_and_Journalists'_Union_Ganabhaban_2024-01-03_(PID-0011626)_(cropped).jpg"],
  ["muhammad-yunus", "Muhammad Yunus", "穆罕默德·尤努斯", "BD", "Bangladesh", "孟加拉国", "Asia", "Chief Adviser of Bangladesh", "孟加拉国首席顾问", 11, 10, "Muhammad_Yunus_speaking_at_Jamuna_State_Guesthouse,_Dhaka_2026-02-16_(cropped).jpg"],
  ["k-p-sharma-oli", "K. P. Sharma Oli", "卡德加·普拉萨德·夏尔马·奥利", "NP", "Nepal", "尼泊尔", "Asia", "Former Prime Minister of Nepal", "尼泊尔前总理", 6, 10, "The_Prime_Minister_of_Nepal,_Shri_KP_Sharma_Oli_at_Bangkok,_in_Thailand_on_April_04,_2025_(cropped).jpg"],
  ["sushila-karki", "Sushila Karki", "苏希拉·卡尔基", "NP", "Nepal", "尼泊尔", "Asia", "Prime Minister of Nepal", "尼泊尔总理", 8, 7, "Sushila_Karki.jpg"],
  ["ranil-wickremesinghe", "Ranil Wickremesinghe", "拉尼尔·维克勒马辛哈", "LK", "Sri Lanka", "斯里兰卡", "Asia", "Former President of Sri Lanka", "斯里兰卡前总统", 7, 12, "President_Dr_Muizzu_meets_Sri_Lankan_President_Ranil_Wickremesinghe_(cropped).jpg"],
  ["anura-kumara-dissanayake", "Anura Kumara Dissanayake", "阿努拉·库马拉·迪萨纳亚克", "LK", "Sri Lanka", "斯里兰卡", "Asia", "President of Sri Lanka", "斯里兰卡总统", 10, 8, "Dissanayake_2026.jpg"],
  ["mohamed-muizzu", "Mohamed Muizzu", "穆罕默德·穆伊祖", "MV", "Maldives", "马尔代夫", "Asia", "President of the Maldives", "马尔代夫总统", 7, 9, "Dr_Muizzu_in_December_2023.jpg"],
  ["thongloun-sisoulith", "Thongloun Sisoulith", "通伦·西苏里", "LA", "Laos", "老挝", "Asia", "General Secretary of Laos", "老挝人民革命党总书记", 7, 6, "Thongloun_Sisoulith_meets_Putin_2026.jpg"],
  ["hun-manet", "Hun Manet", "洪玛奈", "KH", "Cambodia", "柬埔寨", "Asia", "Prime Minister of Cambodia", "柬埔寨首相", 8, 10, "Hun_Manet_on_May_30,_2025_(cropped_2).jpg"],
  ["hun-sen", "Hun Sen", "洪森", "KH", "Cambodia", "柬埔寨", "Asia", "President of the Senate of Cambodia", "柬埔寨参议院主席", 7, 13, "Hun_Sen_July_2019.jpg"],
  ["joko-widodo", "Joko Widodo", "佐科·维多多", "ID", "Indonesia", "印度尼西亚", "Asia", "Former President of Indonesia", "印度尼西亚前总统", 16, 14, "Joko_Widodo_2019_official_portrait.jpg"],
  ["megawati-sukarnoputri", "Megawati Sukarnoputri", "梅加瓦蒂·苏加诺普特丽", "ID", "Indonesia", "印度尼西亚", "Asia", "Former President of Indonesia", "印度尼西亚前总统", 9, 11, "President_Megawati_Sukarnoputri_-_Indonesia.jpg"],
  ["chan-o-cha", "Prayut Chan-o-cha", "巴育·占奥差", "TH", "Thailand", "泰国", "Asia", "Former Prime Minister of Thailand", "泰国前总理", 7, 13, "Prayut_2022.jpg"],
  ["paetongtarn-shinawatra", "Paetongtarn Shinawatra", "佩通坦·钦那瓦", "TH", "Thailand", "泰国", "Asia", "Former Prime Minister of Thailand", "泰国前总理", 8, 12, "Paetongtarn_Shinawatra_HoS_Davos.jpg"],
  ["srettha-thavisin", "Srettha Thavisin", "赛塔·他威信", "TH", "Thailand", "泰国", "Asia", "Former Prime Minister of Thailand", "泰国前总理", 6, 10, "Srettha_Thavisin_21_May_2024.jpg"],
  ["jose-ramos-horta", "José Ramos-Horta", "若泽·拉莫斯·奥尔塔", "TL", "Timor-Leste", "东帝汶", "Asia", "President of Timor-Leste", "东帝汶总统", 7, 5, "Portrait_of_Jose_Ramos-Horta.jpg"],
  ["xanana-gusmao", "Xanana Gusmão", "沙纳纳·古斯芒", "TL", "Timor-Leste", "东帝汶", "Asia", "Prime Minister of Timor-Leste", "东帝汶总理", 6, 6, "PM_Kishida_meeting_with_PM_Gusmão_of_Timor-Leste_(cropped).jpg"],
  ["hassanal-bolkiah", "Hassanal Bolkiah", "哈桑纳尔·博尔基亚", "BN", "Brunei", "文莱", "Asia", "Sultan of Brunei", "文莱苏丹", 8, 7, "Sultan_Hassanal_Bolkiah_-_53857993945.jpg"],
  ["ishaq-dar", "Ishaq Dar", "伊沙克·达尔", "PK", "Pakistan", "巴基斯坦", "Asia", "Deputy Prime Minister of Pakistan", "巴基斯坦副总理", 6, 9],
  ["shehbaz-sharif", "Shehbaz Sharif", "夏巴兹·谢里夫", "PK", "Pakistan", "巴基斯坦", "Asia", "Prime Minister of Pakistan", "巴基斯坦总理", 10, 14, "Economic_Cooperation_Organization_July_2025_-_1751655083_(cropped).jpg"],
  ["asif-ali-zardari", "Asif Ali Zardari", "阿西夫·阿里·扎尔达里", "PK", "Pakistan", "巴基斯坦", "Asia", "President of Pakistan", "巴基斯坦总统", 7, 12, "Asif_Ali_Zardari_-_2024_(3x4_cropped).jpg"],
  ["imran-khan", "Imran Khan", "伊姆兰·汗", "PK", "Pakistan", "巴基斯坦", "Asia", "Former Prime Minister of Pakistan", "巴基斯坦前总理", 18, 15, "Prime_Minister_Imran_Khan_Adresses_the_Forum_01.jpg"],
  ["hassan-sheikh-mohamud", "Hassan Sheikh Mohamud", "哈桑·谢赫·马哈茂德", "SO", "Somalia", "索马里", "Africa", "President of Somalia", "索马里总统", 6, 9, "His_Excellency_President_Hassan_Sheikh_Mohamud_(3x4_cropped).jpg"],
  ["mahmoud-abbas", "Mahmoud Abbas", "马哈茂德·阿巴斯", "PS", "Palestine", "巴勒斯坦", "Asia", "President of Palestine", "巴勒斯坦总统", 8, 14, "Mahmoud_Abbas_2026-01-22.jpg"],
  ["yoweri-museveni", "Yoweri Museveni", "约韦里·穆塞韦尼", "UG", "Uganda", "乌干达", "Africa", "President of Uganda", "乌干达总统", 7, 12, "Museveni_July_2012_(3x4_cropped).jpg"],
  ["paul-kagame", "Paul Kagame", "保罗·卡加梅", "RW", "Rwanda", "卢旺达", "Africa", "President of Rwanda", "卢旺达总统", 9, 11, "Paul_Kagame_2024_(cropped).jpg"],
  ["felix-tshisekedi", "Félix Tshisekedi", "费利克斯·齐塞克迪", "CD", "DR Congo", "刚果（金）", "Africa", "President of DR Congo", "刚果（金）总统", 7, 12, "Felix_Tshisekedi,_President_of_the_Democratic_Republic_of_the_Congo_(55078564106)_(cropped).jpg"],
  ["denis-sassou-nguesso", "Denis Sassou Nguesso", "德尼·萨苏-恩格索", "CG", "Congo", "刚果（布）", "Africa", "President of Congo", "刚果（布）总统", 5, 9, "Denis_Sassou_Nguesso_on_April_29,_2026_(cropped).jpg"],
  ["ali-bongo", "Ali Bongo Ondimba", "阿里·邦戈·翁丁巴", "GA", "Gabon", "加蓬", "Africa", "Former President of Gabon", "加蓬前总统", 4, 10, "President_Bongo_Ondimba_(52054341321)_(cropped).jpg"],
  ["brice-oligui-nguema", "Brice Oligui Nguema", "布里斯·奥利吉·恩圭马", "GA", "Gabon", "加蓬", "Africa", "President of Gabon", "加蓬总统", 7, 8, "Brice_Oligui_Nguema_2025.png"],
  ["teodoro-obiang", "Teodoro Obiang Nguema", "特奥多罗·奥比昂·恩圭马", "GQ", "Equatorial Guinea", "赤道几内亚", "Africa", "President of Equatorial Guinea", "赤道几内亚总统", 4, 11, "2026_Teodoro_Obiang_(cropped).jpg"],
  ["faustin-archange-touadera", "Faustin-Archange Touadéra", "福斯坦-阿尔尚热·图瓦德拉", "CF", "Central African Republic", "中非共和国", "Africa", "President of the Central African Republic", "中非共和国总统", 5, 8, "Visit_of_Faustin-Archange_Touadéra,_President_of_the_Central_African_Republic,_to_the_European_Commission_(P067074-430913,_cropped).jpg"],
  ["mahamat-deby", "Mahamat Déby", "穆罕默德·代比", "TD", "Chad", "乍得", "Africa", "President of Chad", "乍得总统", 6, 9, "Mahamat_Déby_(2).jpg"],
  ["ismael-omar-gueller", "Ismaïl Omar Guelleh", "伊斯梅尔·奥马尔·盖莱", "DJ", "Djibouti", "吉布提", "Africa", "President of Djibouti", "吉布提总统", 5, 8, "Ismail_Omar_Guelleh_2018.jpg"],
  ["abiy-ahmed", "Abiy Ahmed", "阿比·艾哈迈德", "ET", "Ethiopia", "埃塞俄比亚", "Africa", "Prime Minister of Ethiopia", "埃塞俄比亚总理", 10, 13, "Prime_Minister_of_Ethiopia_Abiy_Ahmed_Ali_(cropped).jpg"],
  ["sahle-work-zewde", "Sahle-Work Zewde", "萨赫勒-沃克·祖德", "ET", "Ethiopia", "埃塞俄比亚", "Africa", "Former President of Ethiopia", "埃塞俄比亚前总统", 7, 6],
  ["taye-atske-selassie", "Taye Atske Selassie", "塔耶·阿茨克·塞拉西", "ET", "Ethiopia", "埃塞俄比亚", "Africa", "President of Ethiopia", "埃塞俄比亚总统", 6, 7, "Taye_Atske_Selassie_MFA_Portrait.jpg"],
  ["isaias-afwerki", "Isaias Afwerki", "伊萨亚斯·阿费沃基", "ER", "Eritrea", "厄立特里亚", "Africa", "President of Eritrea", "厄立特里亚总统", 4, 10, "Isaias_Afwerki_2024_(cropped).jpg"],
  ["salva-kiir", "Salva Kiir Mayardit", "萨尔瓦·基尔·马亚尔迪特", "SS", "South Sudan", "南苏丹", "Africa", "President of South Sudan", "南苏丹总统", 5, 11],
  ["john-mahama", "John Mahama", "约翰·马哈马", "GH", "Ghana", "加纳", "Africa", "President of Ghana", "加纳总统", 10, 9, "John_Mahama_in_South_Korea_2026.jpeg"],
  ["hakainde-hichilema", "Hakainde Hichilema", "哈凯恩德·希奇莱马", "ZM", "Zambia", "赞比亚", "Africa", "President of Zambia", "赞比亚总统", 8, 9, "Hakainde_Hichilema_2022_(cropped).jpg"],
  ["irfaan-ali", "Irfaan Ali", "伊尔凡·阿里", "GY", "Guyana", "圭亚那", "South America", "President of Guyana", "圭亚那总统", 8, 7, "Irfaan_Ali_(2026-10-29)_(cropped).jpg"],
  ["luis-arce", "Luis Arce", "路易斯·阿尔塞", "BO", "Bolivia", "玻利维亚", "South America", "Former President of Bolivia", "玻利维亚前总统", 7, 11, "President_Luis_Arce.jpg"],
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
  ["keith-mitchell", "Keith Mitchell", "基思·米切尔", "GD", "Grenada", "格林纳达", "North America", "Former Prime Minister of Grenada", "格林纳达前总理", 4, 6, "Keith_Mitchell_2014.png"],
  ["dickon-mitchell", "Dickon Mitchell", "迪肯·米切尔", "GD", "Grenada", "格林纳达", "North America", "Prime Minister of Grenada", "格林纳达总理", 5, 5, "Prime_Minister_of_Grenada_Mr._Dickon_Mitchell.jpg"],
  ["terrance-drew", "Terrance Drew", "特伦斯·德鲁", "KN", "Saint Kitts and Nevis", "圣基茨和尼维斯", "North America", "Prime Minister of Saint Kitts and Nevis", "圣基茨和尼维斯总理", 5, 5],
  ["philip-j-pierre", "Philip J. Pierre", "菲利普·J·皮埃尔", "LC", "Saint Lucia", "圣卢西亚", "North America", "Prime Minister of Saint Lucia", "圣卢西亚总理", 5, 5, "Philip_Pierre_2025_(cropped).jpg"],
];

export const LEADERS_PART2 = build([...EUROPE, ...ASIA]);


// ---- Africa (clean: no duplicates of parts 1-2, no deceased) ----
const AFRICA2: Row[] = [
  ["macky-sall", "Macky Sall", "麦基·萨勒", "SN", "Senegal", "塞内加尔", "Africa", "Former President of Senegal", "塞内加尔前总统", 7, 10, "2022_Macky_Sall_(cropped).jpg"],
  ["bassirou-diomaye-faye", "Bassirou Diomaye Faye", "巴西鲁·迪奥马耶·法耶", "SN", "Senegal", "塞内加尔", "Africa", "President of Senegal", "塞内加尔总统", 9, 8, "Bassirou_Diomaye_Faye_9_juillet_2025_Washington_DC_(cropped).jpg"],
  ["alassane-ouattara", "Alassane Ouattara", "阿拉萨内·瓦塔拉", "CI", "Côte d'Ivoire", "科特迪瓦", "Africa", "President of Côte d'Ivoire", "科特迪瓦总统", 8, 10, "Alassane_Ouattara_-_2024_(cropped).jpg"],
  ["faure-gnassingbe", "Faure Gnassingbé", "福雷·纳辛贝", "TG", "Togo", "多哥", "Africa", "President of Togo", "多哥总统", 5, 9, "Fumio_Kishida_and_Faure_Gnassingbé_before_the_funeral_of_Shinzo_Abe_(1)_(cropped).jpg"],
  ["patrice-talon", "Patrice Talon", "帕特里斯·塔隆", "BJ", "Benin", "贝宁", "Africa", "President of Benin", "贝宁总统", 7, 8, "On_May_23,_2024,_Benin_President_Patrice_Talon_visited_Brazil.jpg"],
  ["george-weah", "George Weah", "乔治·维阿", "LR", "Liberia", "利比里亚", "Africa", "Former President of Liberia", "利比里亚前总统", 8, 7, "Clar_Weah,_George_Weah,_Joe_Biden,_Jill_Biden_(cropped).jpg"],
  ["joseph-boakai", "Joseph Boakai", "约瑟夫·博阿凯", "LR", "Liberia", "利比里亚", "Africa", "President of Liberia", "利比里亚总统", 7, 8, "Joseph_Boakai_in_Yokohama_(cropped).jpg"],
  ["ellen-johnson-sirleaf", "Ellen Johnson Sirleaf", "埃伦·约翰逊·瑟利夫", "LR", "Liberia", "利比里亚", "Africa", "Former President of Liberia", "利比里亚前总统", 10, 5, "Ellen_Johnson-Sirleaf_(2022)_(cropped).jpg"],
  ["julius-maada-bio", "Julius Maada Bio", "朱利叶斯·马达·比奥", "SL", "Sierra Leone", "塞拉利昂", "Africa", "President of Sierra Leone", "塞拉利昂总统", 6, 9, "Julius_Maada_Bio_-_2023_(cropped).jpg"],
  ["umaro-sissoco-embalo", "Umaro Sissoco Embaló", "乌马罗·西索科·恩巴洛", "GW", "Guinea-Bissau", "几内亚比绍", "Africa", "President of Guinea-Bissau", "几内亚比绍总统", 5, 8, "Umaro_Sissoco_Embaló_White_House_(3x4_cropped).jpg"],
  ["mamady-doumbouya", "Mamady Doumbouya", "马马迪·敦布亚", "GN", "Guinea", "几内亚", "Africa", "President of Guinea", "几内亚总统", 6, 9, "Mamadi_Doumbouya_2022.jpg"],
  ["alpha-conde", "Alpha Condé", "阿尔法·孔戴", "GN", "Guinea", "几内亚", "Africa", "Former President of Guinea", "几内亚前总统", 5, 11, "His_Excellency_President_Alpha_Condé_of_Guinea,_speaking_at_the_UK-Africa_Investment_Summit_in_London,_20_January_2020_20200120120724ZJW_4283_(49418933596)_(cropped).jpg"],
  ["ibrahim-traore", "Ibrahim Traoré", "易卜拉欣·特拉奥雷", "BF", "Burkina Faso", "布基纳法索", "Africa", "President of Burkina Faso", "布基纳法索总统", 8, 9, "Zenit-Slavia_Pr_(1).jpg"],
  ["assimi-goita", "Assimi Goïta", "阿西米·戈伊塔", "ML", "Mali", "马里", "Africa", "President of Mali", "马里总统", 6, 10, "Assimi_Goita_at_the_Kremlin_(2026-10-30)_(cropped).jpg"],
  ["abdourahamane-tiani", "Abdourahamane Tiani", "阿卜杜拉哈曼·蒂亚尼", "NE", "Niger", "尼日尔", "Africa", "President of Niger", "尼日尔总统", 5, 10, "Abdourahamane_Tiani_in_2024_(cropped).png"],
  ["mohamed-bazoum", "Mohamed Bazoum", "穆罕默德·巴祖姆", "NE", "Niger", "尼日尔", "Africa", "Former President of Niger", "尼日尔前总统", 6, 8, "Mohamed_Bazoum_at_the_European_Commission_-_P060245-844068_(cropped).jpg"],
  ["joao-lourenco", "João Lourenço", "若昂·洛伦索", "AO", "Angola", "安哥拉", "Africa", "President of Angola", "安哥拉总统", 7, 10, "23.05.2025_-_Chegada_do_Presidente_da_República_de_Angola,_João_Lourenço_e_da_senhora_Ana_Dias_Lourenço_(54539887154)_(cropped).jpg"],
  ["filipe-nyusi", "Filipe Nyusi", "菲利佩·纽西", "MZ", "Mozambique", "莫桑比克", "Africa", "Former President of Mozambique", "莫桑比克前总统", 6, 9, "PM_in_a_bilateral_meeting_with_the_President_of_the_Republic_of_Mozambique,_Mr._Filipe_Jacinto_Nyusi_during_the_15th_BRICS_Summit_at_Johannesburg,_in_South_Africa_on_August_24,_2023_(1)_(cropped).jpg"],
  ["daniel-chapo", "Daniel Chapo", "丹尼尔·查波", "MZ", "Mozambique", "莫桑比克", "Africa", "President of Mozambique", "莫桑比克总统", 7, 8, "Daniel_Chapo,_November_2025.jpg"],
  ["emmerson-mnangagwa", "Emmerson Mnangagwa", "埃默森·姆南加古瓦", "ZW", "Zimbabwe", "津巴布韦", "Africa", "President of Zimbabwe", "津巴布韦总统", 6, 12, "Emmerson_Mnangagwa_at_US-Africa_Business_Summit,_2023_(3x4).jpg"],
  ["mokgweetsi-masisi", "Mokgweetsi Masisi", "莫克维齐·马西西", "BW", "Botswana", "博茨瓦纳", "Africa", "Former President of Botswana", "博茨瓦纳前总统", 6, 8, "Mokgweetsi_Masisi_May_2023.jpg"],
  ["duma-boko", "Duma Boko", "杜马·博科", "BW", "Botswana", "博茨瓦纳", "Africa", "President of Botswana", "博茨瓦纳总统", 8, 6, "Duma_Boko_2025_(cropped).jpg"],
  ["netumbo-nandi-ndaitwah", "Netumbo Nandi-Ndaitwah", "内通博·南迪-恩代特瓦", "NA", "Namibia", "纳米比亚", "Africa", "President of Namibia", "纳米比亚总统", 8, 6, "Netumbo_Nandi-Ndaitwah_2025.jpg"],
  ["samia-suluhu-hassan", "Samia Suluhu Hassan", "萨米娅·苏卢胡·哈桑", "TZ", "Tanzania", "坦桑尼亚", "Africa", "President of Tanzania", "坦桑尼亚总统", 9, 9, "Samia_Suluhu_at_the_XXIX_St_Petersburg_International_Economic_Forum_-_2026_(cropped).jpg"],
  ["jakaya-kikwete", "Jakaya Kikwete", "贾卡亚·基奎特", "TZ", "Tanzania", "坦桑尼亚", "Africa", "Former President of Tanzania", "坦桑尼亚前总统", 8, 7, "Jakaya_Kikwete_2011_(cropped)_(cropped).jpg"],
  ["andry-rajoelina", "Andry Rajoelina", "安德里·拉乔利纳", "MG", "Madagascar", "马达加斯加", "Africa", "Former President of Madagascar", "马达加斯加前总统", 6, 11, "President_of_the_Republic_of_Madagascar_Andry_Rajoelina,_Abu_Dhabi,_2024.jpg"],
  ["michael-randrianirina", "Michael Randrianirina", "迈克尔·兰德里亚尼里纳", "MG", "Madagascar", "马达加斯加", "Africa", "President of Madagascar", "马达加斯加总统", 6, 8, "Michael_Randrianirina_in_February_2026.jpg"],
  ["wavel-ramkalawan", "Wavel Ramkalawan", "韦维尔·拉姆卡拉旺", "SC", "Seychelles", "塞舌尔", "Africa", "President of Seychelles", "塞舌尔总统", 6, 6, "Wavel_Ramkalawan_-_president_of_Seychelles_(cropped).jpg"],
  ["prithvirajsing-roopun", "Prithvirajsing Roopun", "普里特维拉杰辛格·鲁蓬", "MU", "Mauritius", "毛里求斯", "Africa", "President of Mauritius", "毛里求斯总统", 6, 6, "Prithvirajsing_Roopun_(cropped).jpg"],
  ["pravind-jugnauth", "Pravind Jugnauth", "普拉温德·贾格纳特", "MU", "Mauritius", "毛里求斯", "Africa", "Former Prime Minister of Mauritius", "毛里求斯前总理", 6, 8, "Pravind_Jugnauth,_2024.jpg"],
  ["navin-ramgoolam", "Navin Ramgoolam", "纳文·拉姆古兰", "MU", "Mauritius", "毛里求斯", "Africa", "Prime Minister of Mauritius", "毛里求斯总理", 7, 7, "Navin_Ramgoolam,_2025.jpg"],
  ["azali-assoumani", "Azali Assoumani", "阿扎利·阿苏马尼", "KM", "Comoros", "科摩罗", "Africa", "President of Comoros", "科摩罗总统", 5, 8, "Azali_Assoumani_in_New_York_City_on_September_19,_2023_-_53199606411_(cropped).jpg"],
  ["paul-biya", "Paul Biya", "保罗·比亚", "CM", "Cameroon", "喀麦隆", "Africa", "President of Cameroon", "喀麦隆总统", 6, 14, "Paul_Biya_in_December_14th,_2022.jpg"],
  ["issa-tchiroma-bakary", "Issa Tchiroma Bakary", "伊萨·奇罗马·巴卡里", "CM", "Cameroon", "喀麦隆", "Africa", "Opposition Candidate of Cameroon", "喀麦隆反对派候选人", 7, 7, "Issa_Tchiroma_2018.jpg"],
  ["joseph-kabila", "Joseph Kabila", "约瑟夫·卡比拉", "CD", "DR Congo", "刚果（金）", "Africa", "Former President of DR Congo", "刚果（金）前总统", 6, 12, "Joseph_Kabila_April_2016.jpg"],
  ["moise-katumbi", "Moïse Katumbi", "摩西·卡图姆比", "CD", "DR Congo", "刚果（金）", "Africa", "Opposition Leader of DR Congo", "刚果（金）反对派领袖", 8, 8, "Moïse_Katumbi_en_2016.tiff"],
  ["yemi-osinbajo", "Yemi Osinbajo", "耶米·奥辛巴乔", "NG", "Nigeria", "尼日利亚", "Africa", "Former Vice President of Nigeria", "尼日利亚前副总统", 8, 7, "Yemi_Osinbajo_2017-05-27.jpg"],
  ["atiku-abubakar", "Atiku Abubakar", "阿提库·阿布巴卡尔", "NG", "Nigeria", "尼日利亚", "Africa", "Former Vice President of Nigeria", "尼日利亚前副总统", 7, 11, "Atiku_Abubakar_2023.jpg"],
  ["peter-obi", "Peter Obi", "彼得·奥比", "NG", "Nigeria", "尼日利亚", "Africa", "Former Governor of Anambra", "阿南布拉州前州长", 11, 8, "H.E._Peter_Obi_(cropped).jpg"],
  ["goodluck-jonathan", "Goodluck Jonathan", "古德勒克·乔纳森", "NG", "Nigeria", "尼日利亚", "Africa", "Former President of Nigeria", "尼日利亚前总统", 9, 10, "Goodluck_Jonathan_World_Economic_Forum_2013.jpg"],
  ["omar-al-bashir", "Omar al-Bashir", "奥马尔·巴希尔", "SD", "Sudan", "苏丹", "Africa", "Former President of Sudan", "苏丹前总统", 4, 18, "Omar_al-Bashir,_12th_AU_Summit,_090202-N-0506A-137_cropped.jpg"],
  ["abdel-fattah-al-burhan", "Abdel Fattah al-Burhan", "阿卜杜勒·法塔赫·布尔汉", "SD", "Sudan", "苏丹", "Africa", "President of Sudan", "苏丹总统", 6, 13, "Abdel_Fattah_al-Burhan_in_April_2025_(cropped).jpg"],
  ["mohamed-hamdan-dagalo", "Mohamed Hamdan Dagalo", "穆罕默德·哈姆丹·达加洛", "SD", "Sudan", "苏丹", "Africa", "Leader of the Rapid Support Forces", "快速支援部队领导人", 3, 16, "Mohamed_Hamdan_Dagalo_2022_(cropped).jpg"],
  ["bobi-wine", "Bobi Wine", "博比·瓦因", "UG", "Uganda", "乌干达", "Africa", "Opposition Leader of Uganda", "乌干达反对派领袖", 10, 8, "Bobi_Wine_2024.png"],
  ["kizza-besigye", "Kizza Besigye", "基扎·贝西杰", "UG", "Uganda", "乌干达", "Africa", "Opposition Leader of Uganda", "乌干达反对派领袖", 7, 9, "Kizza_Besigye.png"],
  ["uhuru-kenyatta", "Uhuru Kenyatta", "乌胡鲁·肯雅塔", "KE", "Kenya", "肯尼亚", "Africa", "Former President of Kenya", "肯尼亚前总统", 9, 12, "Uhuru_Kenyatta.png"],
  ["nana-akufo-addo", "Nana Akufo-Addo", "纳纳·阿库福-阿多", "GH", "Ghana", "加纳", "Africa", "Former President of Ghana", "加纳前总统", 6, 11, "Nana_Akufo-Addo_at_European_Development_Days_2017.jpg"],
];

// ---- Oceania ----
const OCEANIA: Row[] = [
  ["peter-dutton", "Peter Dutton", "彼得·达顿", "AU", "Australia", "澳大利亚", "Oceania", "Former Leader of the Opposition of Australia", "澳大利亚前反对党领袖", 10, 18, "Peter_Dutton-2024.jpg"],
  ["sussan-ley", "Sussan Ley", "苏珊·利", "AU", "Australia", "澳大利亚", "Oceania", "Leader of the Opposition of Australia", "澳大利亚反对党领袖", 9, 12, "Sussan_Ley_2019_(Higher_Quality).jpg"],
  ["chris-minns", "Chris Minns", "克里斯·明斯", "AU", "Australia", "澳大利亚", "Oceania", "Premier of New South Wales", "新南威尔士州州长", 8, 7, "Chris_Minns_2023_portrait_cropped.jpg"],
  ["jacinta-allan", "Jacinta Allan", "贾辛塔·艾伦", "AU", "Australia", "澳大利亚", "Oceania", "Premier of Victoria", "维多利亚州州长", 7, 8, "Jacinta_Allan_2025_portrait_cropped.jpg"],
  ["chris-hipkins", "Chris Hipkins", "克里斯·希普金斯", "NZ", "New Zealand", "新西兰", "Oceania", "Former Prime Minister of New Zealand", "新西兰前总理", 9, 11, "Chris_Hipkins_NZ_Labour_(2).jpg"],
  ["jacinda-ardern", "Jacinda Ardern", "杰辛达·阿德恩", "NZ", "New Zealand", "新西兰", "Oceania", "Former Prime Minister of New Zealand", "新西兰前总理", 16, 10, "New_Zealand_Prime_Minister_Jacinda_Ardern_in_2018.jpg"],
  ["sitiveni-rabuka", "Sitiveni Rabuka", "西蒂韦尼·拉布卡", "FJ", "Fiji", "斐济", "Oceania", "Prime Minister of Fiji", "斐济总理", 7, 6, "2025_Sitiveni_Rabuka_(cropped).jpg"],
  ["james-marape", "James Marape", "詹姆斯·马拉佩", "PG", "Papua New Guinea", "巴布亚新几内亚", "Oceania", "Prime Minister of Papua New Guinea", "巴布亚新几内亚总理", 6, 8, "Papua_New_Guinea_Prime_Minister_James_Marape_in_Port_Moresby,_Papua_New_Guinea_on_July_27,_2023_-_230727-D-TT977-0140_(cropped).jpg"],
  ["manasseh-sogavare", "Manasseh Sogavare", "马纳塞·索加瓦雷", "SB", "Solomon Islands", "所罗门群岛", "Oceania", "Former Prime Minister of Solomon Islands", "所罗门群岛前总理", 5, 7, "Манассе_Согаваре_(28532489095).jpg"],
  ["jeremiah-manele", "Jeremiah Manele", "杰里迈亚·马内莱", "SB", "Solomon Islands", "所罗门群岛", "Oceania", "Prime Minister of Solomon Islands", "所罗门群岛总理", 5, 6, "Jeremiah_Manele_January_2026.jpg"],
  ["charlot-salwai", "Charlot Salwai", "夏洛特·萨尔维", "VU", "Vanuatu", "瓦努阿图", "Oceania", "Prime Minister of Vanuatu", "瓦努阿图总理", 5, 6, "Charlot_Salwai,_ITU_Telecom_World_2016_(cropped).jpg"],
  ["feleti-teo", "Feleti Teo", "费莱蒂·特奥", "TV", "Tuvalu", "图瓦卢", "Oceania", "Prime Minister of Tuvalu", "图瓦卢总理", 5, 4],
  ["mark-brown", "Mark Brown", "马克·布朗", "CK", "Cook Islands", "库克群岛", "Oceania", "Prime Minister of the Cook Islands", "库克群岛总理", 5, 5, "Mark_Brown_2023_(cropped).jpg"],
  ["taneti-maamau", "Taneti Maamau", "塔内蒂·马茂", "KI", "Kiribati", "基里巴斯", "Oceania", "President of Kiribati", "基里巴斯总统", 5, 6, "Taneti_Maamau_Feb_2023.jpg"],
  ["david-adeang", "David Adeang", "大卫·阿迪昂", "NR", "Nauru", "瑙鲁", "Oceania", "President of Nauru", "瑙鲁总统", 4, 5, "David_Adeang_in_July_2024_(cropped).jpg"],
  ["surangel-whipps", "Surangel Whipps Jr.", "苏兰格尔·惠普斯", "PW", "Palau", "帕劳", "Oceania", "President of Palau", "帕劳总统", 5, 5, "Surangel_Whipps_Jr_2026.jpg"],
  ["wesley-simina", "Wesley Simina", "韦斯利·西米纳", "FM", "Micronesia", "密克罗尼西亚", "Oceania", "President of Micronesia", "密克罗尼西亚总统", 4, 5, "T.H._Wesley_W._Simina.jpg"],
  ["hilda-heine", "Hilda Heine", "希尔达·海妮", "MH", "Marshall Islands", "马绍尔群岛", "Oceania", "President of the Marshall Islands", "马绍尔群岛总统", 5, 4, "President_of_the_Marshall_Islands_Hilda_Cathy_Heine.jpg"],
  ["kausea-natano", "Kausea Natano", "考塞亚·纳塔诺", "TV", "Tuvalu", "图瓦卢", "Oceania", "Former Prime Minister of Tuvalu", "图瓦卢前总理", 4, 5, "Kausea_Natano_2023.jpg"],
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
  ["thomas-bach", "Thomas Bach", "托马斯·巴赫", "UN", "International Olympic Committee", "国际奥委会", "Global", "Former President of the IOC", "国际奥委会前主席", 10, 9, "Thomas_Bach_in_2024.jpg"],
  ["kirsty-coventry", "Kirsty Coventry", "柯丝蒂·考文垂", "UN", "International Olympic Committee", "国际奥委会", "Global", "President of the IOC", "国际奥委会主席", 11, 7, "Kirsty_Coventry_2025.jpg"],
  ["kaja-kallas", "Kaja Kallas", "卡娅·卡拉斯", "EU", "European Union", "欧盟", "Regional", "High Representative of the EU", "欧盟外交与安全政策高级代表", 12, 10, "Kaja_Kallas,_High_Representative_of_the_Union,_and_Vice-President_of_the_European_Commission_(3x4_cropped).jpg"],
  ["mark-rutte", "Mark Rutte", "马克·吕特", "EU", "NATO", "北约", "Regional", "Secretary General of NATO", "北约秘书长", 15, 12, "Mark_Rutte_NATO_Secretary_General_2026_(cropped).jpg"],
  ["jens-stoltenberg", "Jens Stoltenberg", "延斯·斯托尔滕贝格", "EU", "NATO", "北约", "Regional", "Former Secretary General of NATO", "北约前秘书长", 12, 10, "Jens_Stoltenberg,_Minister_of_Finance_of_Norway,_at_the_Munich_Security_Conference_in_Munich,_Germany_on_February_14,_2025_(cropped).jpg"],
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
  ["eric-adams", "Eric Adams", "埃里克·亚当斯", "US", "United States", "美国", "North America", "Former Mayor of New York City", "纽约市前市长", 9, 18, "Eric_Adams_2016_(cropped).jpg"],
  ["karen-bass", "Karen Bass", "卡伦·巴斯", "US", "United States", "美国", "North America", "Mayor of Los Angeles", "洛杉矶市长", 10, 12, "Karen_Bass,_2023_(cropped).jpg"],
  ["brandon-johnson", "Brandon Johnson", "布兰登·约翰逊", "US", "United States", "美国", "North America", "Mayor of Chicago", "芝加哥市长", 8, 13, "Brandon_Johnson_2024.jpg"],
  ["muriel-bowser", "Muriel Bowser", "穆丽尔·鲍泽", "US", "United States", "美国", "North America", "Mayor of Washington, D.C.", "华盛顿特区市长", 9, 10, "Mayor_Bowser_Headshot_hi_(cropped)_(cropped).jpg"],
  ["michelle-wu", "Michelle Wu", "米歇尔·吴", "US", "United States", "美国", "North America", "Mayor of Boston", "波士顿市长", 11, 8, "Michelle_Wu_at_Roxbury_Community_College_in_January_2024_(5435592).jpg"],
  ["daniel-lurie", "Daniel Lurie", "丹尼尔·卢里", "US", "United States", "美国", "North America", "Mayor of San Francisco", "旧金山市长", 9, 8, "Daniel_Lurie_Headshot.jpg"],
];

// ---- Latin America / Middle East / Asia: former leaders & opposition ----
const WORLD2: Row[] = [
  ["jair-bolsonaro", "Jair Bolsonaro", "雅伊尔·博索纳罗", "BR", "Brazil", "巴西", "South America", "Former President of Brazil", "巴西前总统", 19, 29, "Jair_Bolsonaro_em_24_de_abril_de_2019_(1)_(cropped).jpg"],
  ["dilma-rousseff", "Dilma Rousseff", "迪尔玛·罗塞夫", "BR", "Brazil", "巴西", "South America", "Former President of Brazil", "巴西前总统", 14, 20, "Dilma_Rousseff_-_foto_oficial_2011-01-09_(cropped).jpg"],
  ["mauricio-macri", "Mauricio Macri", "毛里西奥·马克里", "AR", "Argentina", "阿根廷", "South America", "Former President of Argentina", "阿根廷前总统", 12, 18, "Retrato_oficial_del_Presidente_Mauricio_Macri.jpg"],
  ["alberto-fernandez", "Alberto Fernández", "阿尔韦托·费尔南德斯", "AR", "Argentina", "阿根廷", "South America", "Former President of Argentina", "阿根廷前总统", 8, 19, "Mensaje_de_fin_de_año_del_Presidente_Alberto_Fernández_(cropped).jpg"],
  ["cristina-fernandez-de-kirchner", "Cristina Fernández de Kirchner", "克里斯蒂娜·费尔南德斯·德基什内尔", "AR", "Argentina", "阿根廷", "South America", "Former President of Argentina", "阿根廷前总统", 13, 21, "Cristina_Fernández_de_Kirchner_en_la_Apertura_de_Sesiones_Ordinarias_2022_(cropped).jpg"],
  ["victoria-villarruel", "Victoria Villarruel", "维多利亚·比利亚鲁埃尔", "AR", "Argentina", "阿根廷", "South America", "Vice President of Argentina", "阿根廷副总统", 11, 13, "Victoria_villarruel_2025_(cropped).jpg"],
  ["patricia-bullrich", "Patricia Bullrich", "帕特里夏·布尔里奇", "AR", "Argentina", "阿根廷", "South America", "Former Security Minister of Argentina", "阿根廷前安全部长", 10, 12, "Patricia_Bullrich_-_Retrato_Oficial_2024.png"],
  ["evo-morales", "Evo Morales", "埃沃·莫拉莱斯", "BO", "Bolivia", "玻利维亚", "South America", "Former President of Bolivia", "玻利维亚前总统", 10, 17, "Evo_Morales_Ayma_(cropped_3).jpg"],
  ["rafael-correa", "Rafael Correa", "拉斐尔·科雷亚", "EC", "Ecuador", "厄瓜多尔", "South America", "Former President of Ecuador", "厄瓜多尔前总统", 11, 15, "Rafael_Correa,_Ecuador_expresident.jpg"],
  ["ivan-duque", "Iván Duque", "伊万·杜克", "CO", "Colombia", "哥伦比亚", "South America", "Former President of Colombia", "哥伦比亚前总统", 9, 16, "Iván_Duque_Márquez_(49610487797)_(cropped).jpg"],
  ["juan-manuel-santos", "Juan Manuel Santos", "胡安·曼努埃尔·桑托斯", "CO", "Colombia", "哥伦比亚", "South America", "Former President of Colombia", "哥伦比亚前总统", 11, 12, "Juan_Manuel_Santos_in_2018.jpg"],
  ["alvaro-uribe", "Álvaro Uribe", "阿尔瓦罗·乌里韦", "CO", "Colombia", "哥伦比亚", "South America", "Former President of Colombia", "哥伦比亚前总统", 10, 18, "Presidente_Álvaro_Uribe_Vélez.jpg"],
  ["michelle-bachelet", "Michelle Bachelet", "米歇尔·巴切莱特", "CL", "Chile", "智利", "South America", "Former President of Chile", "智利前总统", 14, 11, "Portrait_Michelle_Bachelet.jpg"],
  ["jose-antonio-kast", "José Antonio Kast", "何塞·安东尼奥·卡斯特", "CL", "Chile", "智利", "South America", "President-elect of Chile", "智利当选总统", 12, 14, "Retrato_Presidente_José_Antonio_Kast.png"],
  ["pedro-castillo", "Pedro Castillo", "佩德罗·卡斯蒂略", "PE", "Peru", "秘鲁", "South America", "Former President of Peru", "秘鲁前总统", 7, 16, "Pedro_Castillo_portrait.png"],
  ["keiko-fujimori", "Keiko Fujimori", "藤森惠子", "PE", "Peru", "秘鲁", "South America", "Opposition Leader of Peru", "秘鲁反对派领袖", 10, 14, "Presidenta_Keiko_Fujimori.jpg"],
  ["king-salman", "Salman bin Abdulaziz", "萨勒曼·本·阿卜杜勒-阿齐兹", "SA", "Saudi Arabia", "沙特阿拉伯", "Asia", "King of Saudi Arabia", "沙特阿拉伯国王", 12, 14, "Salman_of_Saudi_Arabia_-_2020_(49563590728)_(cropped).jpg"],
  ["mohammed-bin-rashid", "Mohammed bin Rashid Al Maktoum", "穆罕默德·本·拉希德·阿勒马克图姆", "AE", "United Arab Emirates", "阿联酋", "Asia", "Prime Minister of the UAE", "阿联酋总理", 11, 9, "Mohammed_bin_Rashid_Al_Maktoum_(15-02-2021).jpg"],
  ["fumio-kishida", "Fumio Kishida", "岸田文雄", "JP", "Japan", "日本", "Asia", "Former Prime Minister of Japan", "日本前首相", 11, 15, "Fumio_Kishida_20211005_(cropped).jpg"],
  ["shigeru-ishiba", "Shigeru Ishiba", "石破茂", "JP", "Japan", "日本", "Asia", "Former Prime Minister of Japan", "日本前首相", 10, 14, "Ishiba_Shigeru_20241001_(cropped).jpg"],
  ["yoon-suk-yeol", "Yoon Suk Yeol", "尹锡悦", "KR", "South Korea", "韩国", "Asia", "Former President of South Korea", "韩国前总统", 9, 22, "South_Korea_President_Yoon_Suk_Yeol_portrait_(crop).jpg"],
  ["hsiao-bi-khim", "Hsiao Bi-khim", "萧美琴", "TW", "Republic of China", "中华民国", "Asia", "Vice Head of state · Republic of China", "中华民国副元首", 12, 10, "蕭美琴副總統_1.jpg"],
  ["han-kuo-yu", "Han Kuo-yu", "韩国瑜", "TW", "Republic of China", "中华民国", "Asia", "President of the Legislative Yuan", "立法院院长", 11, 14, "立法院長韓國瑜.jpg"],
  ["ko-wen-je", "Ko Wen-je", "柯文哲", "TW", "Republic of China", "中华民国", "Asia", "Former Chairman of the Taiwan People's Party", "台湾民众党前主席", 10, 13, "民眾黨創黨主席柯文哲2026年照片.jpg"],
  ["sara-duterte", "Sara Duterte", "莎拉·杜特尔特", "PH", "Philippines", "菲律宾", "Asia", "Vice President of the Philippines", "菲律宾副总统", 11, 14, "Vice_President_Sara_Z._Duterte_(6x9_cropped).jpg"],
  ["rodrigo-duterte", "Rodrigo Duterte", "罗德里戈·杜特尔特", "PH", "Philippines", "菲律宾", "Asia", "Former President of the Philippines", "菲律宾前总统", 12, 19, "President_Rodrigo_Duterte_portrait_(cropped).jpg"],
  ["gibran-rakabuming", "Gibran Rakabuming Raka", "吉布兰·拉卡布明·拉卡", "ID", "Indonesia", "印度尼西亚", "Asia", "Vice President of Indonesia", "印度尼西亚副总统", 9, 12, "Gibran_Rakabuming_2024_official_portrait.jpg"],
  ["najib-razak", "Najib Razak", "纳吉布·拉扎克", "MY", "Malaysia", "马来西亚", "Asia", "Former Prime Minister of Malaysia", "马来西亚前总理", 6, 17, "Najib_Razak_2008-08-21.jpg"],
  ["mahathir-mohamad", "Mahathir Mohamad", "马哈蒂尔·穆罕默德", "MY", "Malaysia", "马来西亚", "Asia", "Former Prime Minister of Malaysia", "马来西亚前总理", 11, 13, "Mahathir_Mohamad_13112018_(cropped).jpg"],
  ["lee-hsien-loong", "Lee Hsien Loong", "李显龙", "SG", "Singapore", "新加坡", "Asia", "Former Prime Minister of Singapore", "新加坡前总理", 13, 8, "1_lee_hsien_loong_2026.jpg"],
  ["tharman-shanmugaratnam", "Tharman Shanmugaratnam", "尚达曼", "SG", "Singapore", "新加坡", "Asia", "President of Singapore", "新加坡总统", 14, 6, "Tharman_Shanmugaratnam_Official_photo_2023.tif"],
  ["aung-san-suu-kyi", "Aung San Suu Kyi", "昂山素季", "MM", "Myanmar", "缅甸", "Asia", "Former State Counsellor of Myanmar", "缅甸前国务资政", 13, 12, "Aung_San_Suu_Kyi_at_the_Enthronement_of_Naruhito_(1).jpg"],
  ["min-aung-hlaing", "Min Aung Hlaing", "敏昂莱", "MM", "Myanmar", "缅甸", "Asia", "Leader of Myanmar", "缅甸领导人", 4, 19, "President_Min_Aung_Hlaing_2026_(cropped).jpg"],
  ["christine-lagarde", "Christine Lagarde", "克里斯蒂娜·拉加德", "EU", "European Union", "欧盟", "Regional", "President of the European Central Bank", "欧洲央行行长", 12, 9, "Lagarde_ECB_Portrait_2019.jpg"],
  ["mario-draghi", "Mario Draghi", "马里奥·德拉吉", "IT", "Italy", "意大利", "Europe", "Former Prime Minister of Italy", "意大利前总理", 13, 11, "Mario_Draghi_in_2021_crop.jpg"],
  ["matteo-salvini", "Matteo Salvini", "马泰奥·萨尔维尼", "IT", "Italy", "意大利", "Europe", "Deputy Prime Minister of Italy", "意大利副总理", 9, 14, "Matteo_Salvini_2025_(cropped).jpg"],
  ["jaroslaw-kaczynski", "Jarosław Kaczyński", "雅罗斯瓦夫·卡钦斯基", "PL", "Poland", "波兰", "Europe", "Leader of Law and Justice", "法律与公正党领袖", 10, 16, "Jarosław_Kaczyński,_wicepremier_(cropped).png"],
  ["mateusz-morawiecki", "Mateusz Morawiecki", "马特乌什·莫拉维茨基", "PL", "Poland", "波兰", "Europe", "Former Prime Minister of Poland", "波兰前总理", 9, 13, "Mateusz_Morawiecki_official_portrait_(2023).jpg"],
  ["andrzej-duda", "Andrzej Duda", "安杰伊·杜达", "PL", "Poland", "波兰", "Europe", "Former President of Poland", "波兰前总统", 11, 14, "President_of_Poland_Andrzej_Duda_Full_Resolution_(3x4_cropped).jpg"],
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
  ["andras-baka", "András Baka", "安德拉斯·鲍考", "HU", "Hungary", "匈牙利", "Europe", "Former President of the Curia of Hungary", "匈牙利前最高法院院长", 8, 9, "András_Baka_(cropped_2).png"],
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
};
const LAUNCH_DATE = "2026-12-05";
export function addedDate(l: Leader): string {
  return ADDED_AT[l.slug] ?? LAUNCH_DATE;
}

export function boardLeaders(): Leader[] {
  // Homepage board order = the Muse v74 board order, transcribed from
  // the user's Muse screenshots (first 40 cards). The Muse version's
  // full 380 order is not recorded anywhere, so positions 41+ follow
  // file order. Do NOT re-sort by seed totals: with all live votes at 0,
  // Heat / Positive-share sorts are stable and preserve this order.
  const bySlug = new Map(LEADERS.map((l) => [l.slug, l]));
  const ordered = MUSE_ORDER.map((s) => bySlug.get(s)!).filter(Boolean);
  const seen = new Set(ordered.map((l) => l.slug));
  const full = [...ordered, ...LEADERS.filter((l) => !seen.has(l.slug))];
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
