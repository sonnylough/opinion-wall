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
  ["donald-trump", "Donald Trump", "唐纳德·特朗普", "US", "United States", "美国", "North America", "President of the United States", "美国总统", 124, 96, "Donald Trump official portrait.jpg"],
  ["jd-vance", "JD Vance", "J·D·万斯", "US", "United States", "美国", "North America", "Vice President of the United States", "美国副总统", 58, 41],
  ["elizabeth-warren", "Elizabeth Warren", "伊丽莎白·沃伦", "US", "United States", "美国", "North America", "United States Senator · Massachusetts", "美国参议员 · 马萨诸塞州", 47, 22],
  ["ron-desantis", "Ron DeSantis", "罗恩·德桑蒂斯", "US", "United States", "美国", "North America", "Governor of Florida", "佛罗里达州州长", 39, 31],
  ["gavin-newsom", "Gavin Newsom", "加文·纽森", "US", "United States", "美国", "North America", "Governor of California", "加利福尼亚州州长", 44, 38],
  ["zohran-mamdani", "Zohran Mamdani", "佐赫兰·马姆达尼", "US", "United States", "美国", "North America", "Mayor of New York City", "纽约市市长", 36, 18],
  ["mike-johnson", "Mike Johnson", "迈克·约翰逊", "US", "United States", "美国", "North America", "Speaker of the House", "众议院议长", 21, 19],
  ["chuck-schumer", "Chuck Schumer", "查克·舒默", "US", "United States", "美国", "North America", "Senate Minority Leader", "参议院少数党领袖", 18, 24],
  ["hakeem-jeffries", "Hakeem Jeffries", "哈基姆·杰弗里斯", "US", "United States", "美国", "North America", "House Minority Leader", "众议院少数党领袖", 16, 14],
  ["john-thune", "John Thune", "约翰·图恩", "US", "United States", "美国", "North America", "Senate Majority Leader", "参议院多数党领袖", 14, 12],
  ["marco-rubio", "Marco Rubio", "马尔科·鲁比奥", "US", "United States", "美国", "North America", "Secretary of State", "国务卿", 22, 26],
  ["pete-hegseth", "Pete Hegseth", "皮特·赫格塞斯", "US", "United States", "美国", "North America", "Secretary of Defense", "国防部长", 17, 23],
  ["scott-bessent", "Scott Bessent", "斯科特·贝森特", "US", "United States", "美国", "North America", "Secretary of the Treasury", "财政部长", 12, 11],
  ["pam-bondi", "Pam Bondi", "帕姆·邦迪", "US", "United States", "美国", "North America", "Attorney General", "司法部长", 15, 19],
  ["kristi-noem", "Kristi Noem", "克里斯蒂·诺姆", "US", "United States", "美国", "North America", "Secretary of Homeland Security", "国土安全部长", 13, 21],
  ["robert-kennedy-jr", "Robert F. Kennedy Jr.", "小罗伯特·F·肯尼迪", "US", "United States", "美国", "North America", "Secretary of Health and Human Services", "卫生与公众服务部长", 19, 25],
  ["bernie-sanders", "Bernie Sanders", "伯尼·桑德斯", "US", "United States", "美国", "North America", "United States Senator · Vermont", "美国参议员 · 佛蒙特州", 41, 15],
  ["ted-cruz", "Ted Cruz", "泰德·克鲁兹", "US", "United States", "美国", "North America", "United States Senator · Texas", "美国参议员 · 得克萨斯州", 18, 29],
  ["alexandria-ocasio-cortez", "Alexandria Ocasio-Cortez", "亚历山德里娅·奥卡西奥-科尔特斯", "US", "United States", "美国", "North America", "U.S. Representative · New York", "美国众议员 · 纽约州", 33, 21],
  ["greg-abbott", "Greg Abbott", "格雷格·阿博特", "US", "United States", "美国", "North America", "Governor of Texas", "得克萨斯州州长", 16, 22],
  ["kathy-hochul", "Kathy Hochul", "凯西·霍楚尔", "US", "United States", "美国", "North America", "Governor of New York", "纽约州州长", 12, 15],
  ["josh-shapiro", "Josh Shapiro", "乔什·夏皮罗", "US", "United States", "美国", "North America", "Governor of Pennsylvania", "宾夕法尼亚州州长", 14, 9],
  ["wes-moore", "Wes Moore", "韦斯·摩尔", "US", "United States", "美国", "North America", "Governor of Maryland", "马里兰州州长", 11, 7],
  ["andy-beshear", "Andy Beshear", "安迪·贝希尔", "US", "United States", "美国", "North America", "Governor of Kentucky", "肯塔基州州长", 13, 8],
  ["jared-polis", "Jared Polis", "贾里德·波利斯", "US", "United States", "美国", "North America", "Governor of Colorado", "科罗拉多州州长", 10, 8],
  ["maura-healey", "Maura Healey", "莫拉·希利", "US", "United States", "美国", "North America", "Governor of Massachusetts", "马萨诸塞州州长", 9, 8],
  ["tim-walz", "Tim Walz", "蒂姆·沃尔兹", "US", "United States", "美国", "North America", "Governor of Minnesota", "明尼苏达州州长", 12, 13],
  ["j-b-pritzker", "J. B. Pritzker", "J·B·普里茨克", "US", "United States", "美国", "North America", "Governor of Illinois", "伊利诺伊州州长", 11, 10],
  ["gretchen-whitmer", "Gretchen Whitmer", "格雷琴·惠特默", "US", "United States", "美国", "North America", "Governor of Michigan", "密歇根州州长", 13, 12],
  ["glenn-youngkin", "Glenn Youngkin", "格伦·杨金", "US", "United States", "美国", "North America", "Governor of Virginia", "弗吉尼亚州州长", 9, 11],
];

// ---- China PR / Republic of China (kept distinct) ----
const CN: Row[] = [
  ["xi-jinping", "Xi Jinping", "习近平", "CN", "China PR", "中华人民共和国", "Asia", "Head of state · China PR", "国家元首 · 中华人民共和国", 88, 34, "Xi Jinping in 2025.jpg"],
  ["li-qiang", "Li Qiang", "李强", "CN", "China PR", "中华人民共和国", "Asia", "Head of government · China PR", "政府首脑 · 中华人民共和国", 41, 19],
  ["lai-ching-te", "Lai Ching-te", "赖清德", "TW", "Republic of China", "中华民国", "Asia", "Head of state · Republic of China", "国家元首 · 中华民国", 22, 31],
  ["cho-jung-tai", "Cho Jung-tai", "卓荣泰", "TW", "Republic of China", "中华民国", "Asia", "Head of government · Republic of China", "政府首脑 · 中华民国", 9, 14],
];

// ---- G20 / major world leaders ----
const WORLD1: Row[] = [
  ["vladimir-putin", "Vladimir Putin", "弗拉基米尔·普京", "RU", "Russia", "俄罗斯", "Europe", "President of Russia", "俄罗斯总统", 52, 71],
  ["volodymyr-zelenskyy", "Volodymyr Zelenskyy", "弗拉基米尔·泽连斯基", "UA", "Ukraine", "乌克兰", "Europe", "President of Ukraine", "乌克兰总统", 68, 29],
  ["emmanuel-macron", "Emmanuel Macron", "埃马纽埃尔·马克龙", "FR", "France", "法国", "Europe", "President of France", "法国总统", 31, 44],
  ["friedrich-merz", "Friedrich Merz", "弗里德里希·默茨", "DE", "Germany", "德国", "Europe", "Chancellor of Germany", "德国总理", 24, 26],
  ["frank-walter-steinmeier", "Frank-Walter Steinmeier", "弗兰克-瓦尔特·施泰因迈尔", "DE", "Germany", "德国", "Europe", "President of Germany", "德国总统", 18, 9],
  ["keir-starmer", "Keir Starmer", "基尔·斯塔默", "GB", "United Kingdom", "英国", "Europe", "Prime Minister of the United Kingdom", "英国首相", 29, 38],
  ["charles-iii", "Charles III", "查尔斯三世", "GB", "United Kingdom", "英国", "Europe", "King of the United Kingdom", "英国国王", 34, 12],
  ["giorgia-meloni", "Giorgia Meloni", "乔治娅·梅洛尼", "IT", "Italy", "意大利", "Europe", "Prime Minister of Italy", "意大利总理", 33, 27],
  ["pedro-sanchez", "Pedro Sánchez", "佩德罗·桑切斯", "ES", "Spain", "西班牙", "Europe", "Prime Minister of Spain", "西班牙首相", 26, 30],
  ["narendra-modi", "Narendra Modi", "纳伦德拉·莫迪", "IN", "India", "印度", "Asia", "Prime Minister of India", "印度总理", 71, 33],
  ["droupadi-murmu", "Droupadi Murmu", "德劳帕迪·穆尔穆", "IN", "India", "印度", "Asia", "President of India", "印度总统", 21, 8],
  ["luiz-inacio-lula-da-silva", "Luiz Inácio Lula da Silva", "路易斯·伊纳西奥·卢拉·达席尔瓦", "BR", "Brazil", "巴西", "South America", "President of Brazil", "巴西总统", 44, 39],
  ["claudia-sheinbaum", "Claudia Sheinbaum", "克劳迪娅·辛鲍姆", "MX", "Mexico", "墨西哥", "North America", "President of Mexico", "墨西哥总统", 38, 21],
  ["justin-trudeau", "Justin Trudeau", "贾斯廷·特鲁多", "CA", "Canada", "加拿大", "North America", "Former Prime Minister of Canada", "加拿大前总理", 25, 34],
  ["mark-carney", "Mark Carney", "马克·卡尼", "CA", "Canada", "加拿大", "North America", "Prime Minister of Canada", "加拿大总理", 28, 18],
  ["anthony-albanese", "Anthony Albanese", "安东尼·阿尔巴尼斯", "AU", "Australia", "澳大利亚", "Oceania", "Prime Minister of Australia", "澳大利亚总理", 24, 19],
  ["christopher-luxon", "Christopher Luxon", "克里斯托弗·卢克森", "NZ", "New Zealand", "新西兰", "Oceania", "Prime Minister of New Zealand", "新西兰总理", 12, 14],
  ["sanae-takaichi", "Sanae Takaichi", "高市早苗", "JP", "Japan", "日本", "Asia", "Prime Minister of Japan", "日本首相", 29, 22],
  ["naruhito", "Naruhito", "德仁", "JP", "Japan", "日本", "Asia", "Emperor of Japan", "日本天皇", 31, 6],
  ["lee-jae-myung", "Lee Jae-myung", "李在明", "KR", "South Korea", "韩国", "Asia", "President of South Korea", "韩国总统", 34, 26],
  ["prabowo-subianto", "Prabowo Subianto", "普拉博沃·苏比安托", "ID", "Indonesia", "印度尼西亚", "Asia", "President of Indonesia", "印度尼西亚总统", 27, 23],
  ["anwar-ibrahim", "Anwar Ibrahim", "安瓦尔·易卜拉欣", "MY", "Malaysia", "马来西亚", "Asia", "Prime Minister of Malaysia", "马来西亚总理", 21, 16],
  ["lawrence-wong", "Lawrence Wong", "黄循财", "SG", "Singapore", "新加坡", "Asia", "Prime Minister of Singapore", "新加坡总理", 19, 9],
  ["ferdinand-marcos-jr", "Ferdinand Marcos Jr.", "小费迪南德·马科斯", "PH", "Philippines", "菲律宾", "Asia", "President of the Philippines", "菲律宾总统", 17, 24],
  ["to-lam", "Tô Lâm", "苏林", "VN", "Vietnam", "越南", "Asia", "General Secretary of Vietnam", "越南共产党总书记", 15, 12],
  ["anutin-charnvirakul", "Anutin Charnvirakul", "阿努廷·查恩维拉库尔", "TH", "Thailand", "泰国", "Asia", "Prime Minister of Thailand", "泰国总理", 11, 13],
  ["recep-tayyip-erdogan", "Recep Tayyip Erdoğan", "雷杰普·塔伊普·埃尔多安", "TR", "Turkey", "土耳其", "Asia", "President of Turkey", "土耳其总统", 36, 41],
  ["benjamin-netanyahu", "Benjamin Netanyahu", "本雅明·内塔尼亚胡", "IL", "Israel", "以色列", "Asia", "Prime Minister of Israel", "以色列总理", 24, 47],
  ["isaac-herzog", "Isaac Herzog", "伊萨克·赫尔佐格", "IL", "Israel", "以色列", "Asia", "President of Israel", "以色列总统", 14, 11],
  ["mohammed-bin-salman", "Mohammed bin Salman", "穆罕默德·本·萨勒曼", "SA", "Saudi Arabia", "沙特阿拉伯", "Asia", "Crown Prince of Saudi Arabia", "沙特阿拉伯王储", 28, 25],
  ["mohamed-bin-zayed", "Mohamed bin Zayed", "穆罕默德·本·扎耶德", "AE", "United Arab Emirates", "阿联酋", "Asia", "President of the UAE", "阿联酋总统", 19, 12],
  ["abdel-fattah-el-sisi", "Abdel Fattah el-Sisi", "阿卜杜勒-法塔赫·塞西", "EG", "Egypt", "埃及", "Africa", "President of Egypt", "埃及总统", 16, 22],
  ["cyril-ramaphosa", "Cyril Ramaphosa", "西里尔·拉马福萨", "ZA", "South Africa", "南非", "Africa", "President of South Africa", "南非总统", 21, 19],
  ["bola-tinubu", "Bola Tinubu", "博拉·蒂努布", "NG", "Nigeria", "尼日利亚", "Africa", "President of Nigeria", "尼日利亚总统", 13, 21],
  ["william-ruto", "William Ruto", "威廉·鲁托", "KE", "Kenya", "肯尼亚", "Africa", "President of Kenya", "肯尼亚总统", 12, 18],
  ["javier-milei", "Javier Milei", "哈维尔·米莱", "AR", "Argentina", "阿根廷", "South America", "President of Argentina", "阿根廷总统", 26, 24],
  ["gabriel-boric", "Gabriel Boric", "加夫列尔·博里奇", "CL", "Chile", "智利", "South America", "President of Chile", "智利总统", 18, 19],
  ["gustavo-petro", "Gustavo Petro", "古斯塔沃·佩特罗", "CO", "Colombia", "哥伦比亚", "South America", "President of Colombia", "哥伦比亚总统", 15, 23],
  ["dina-boluarte", "Dina Boluarte", "迪娜·博卢阿特", "PE", "Peru", "秘鲁", "South America", "President of Peru", "秘鲁总统", 7, 19],
  ["daniel-noboa", "Daniel Noboa", "丹尼尔·诺沃亚", "EC", "Ecuador", "厄瓜多尔", "South America", "President of Ecuador", "厄瓜多尔总统", 12, 11],
];

export const LEADERS_PART1 = build([...US, ...CN, ...WORLD1]);

// ---- Europe ----
const EUROPE: Row[] = [
  ["ursula-von-der-leyen", "Ursula von der Leyen", "乌尔苏拉·冯德莱恩", "EU", "European Union", "欧盟", "Regional", "President of the European Commission", "欧盟委员会主席", 26, 24],
  ["antonio-costa", "António Costa", "安东尼奥·科斯塔", "EU", "European Union", "欧盟", "Regional", "President of the European Council", "欧洲理事会主席", 14, 11],
  ["roberta-metsola", "Roberta Metsola", "罗伯塔·梅措拉", "EU", "European Union", "欧盟", "Regional", "President of the European Parliament", "欧洲议会议长", 12, 9],
  ["karol-nawrocki", "Karol Nawrocki", "卡罗尔·纳夫罗茨基", "PL", "Poland", "波兰", "Europe", "President of Poland", "波兰总统", 15, 16],
  ["donald-tusk", "Donald Tusk", "唐纳德·图斯克", "PL", "Poland", "波兰", "Europe", "Prime Minister of Poland", "波兰总理", 19, 18],
  ["viktor-orban", "Viktor Orbán", "维克托·欧尔班", "HU", "Hungary", "匈牙利", "Europe", "Prime Minister of Hungary", "匈牙利总理", 21, 23],
  ["dick-schoof", "Dick Schoof", "迪克·斯霍夫", "NL", "Netherlands", "荷兰", "Europe", "Prime Minister of the Netherlands", "荷兰首相", 11, 13],
  ["willem-alexander", "Willem-Alexander", "威廉-亚历山大", "NL", "Netherlands", "荷兰", "Europe", "King of the Netherlands", "荷兰国王", 16, 7],
  ["ulf-kristersson", "Ulf Kristersson", "乌尔夫·克里斯特松", "SE", "Sweden", "瑞典", "Europe", "Prime Minister of Sweden", "瑞典首相", 10, 12],
  ["jonas-gahr-store", "Jonas Gahr Støre", "约纳斯·加尔·斯特勒", "NO", "Norway", "挪威", "Europe", "Prime Minister of Norway", "挪威首相", 13, 10],
  ["mette-frederiksen", "Mette Frederiksen", "梅特·弗雷德里克森", "DK", "Denmark", "丹麦", "Europe", "Prime Minister of Denmark", "丹麦首相", 14, 11],
  ["alexander-stubb", "Alexander Stubb", "亚历山大·斯图布", "FI", "Finland", "芬兰", "Europe", "President of Finland", "芬兰总统", 12, 8],
  ["petteri-orpo", "Petteri Orpo", "彼得里·奥尔波", "FI", "Finland", "芬兰", "Europe", "Prime Minister of Finland", "芬兰总理", 9, 10],
  ["karl-nehammer", "Karl Nehammer", "卡尔·内哈默", "AT", "Austria", "奥地利", "Europe", "Former Chancellor of Austria", "奥地利前总理", 8, 11],
  ["christian-stocker", "Christian Stocker", "克里斯蒂安·施托克", "AT", "Austria", "奥地利", "Europe", "Chancellor of Austria", "奥地利总理", 7, 9],
  ["alexander-van-der-bellen", "Alexander Van der Bellen", "亚历山大·范德贝伦", "AT", "Austria", "奥地利", "Europe", "President of Austria", "奥地利总统", 13, 6],
  ["karin-keller-sutter", "Karin Keller-Sutter", "卡琳·凯勒-祖特尔", "CH", "Switzerland", "瑞士", "Europe", "President of Switzerland", "瑞士总统", 11, 7],
  ["bart-de-wever", "Bart De Wever", "巴尔特·德韦弗", "BE", "Belgium", "比利时", "Europe", "Prime Minister of Belgium", "比利时首相", 9, 10],
  ["luc-frieden", "Luc Frieden", "吕克·弗里登", "LU", "Luxembourg", "卢森堡", "Europe", "Prime Minister of Luxembourg", "卢森堡首相", 7, 5],
  ["micheal-martin", "Micheál Martin", "米歇尔·马丁", "IE", "Ireland", "爱尔兰", "Europe", "Taoiseach of Ireland", "爱尔兰总理", 11, 9],
  ["kyriakos-mitsotakis", "Kyriakos Mitsotakis", "基里亚科斯·米佐塔基斯", "GR", "Greece", "希腊", "Europe", "Prime Minister of Greece", "希腊总理", 12, 14],
  ["luis-montenegro", "Luís Montenegro", "路易斯·蒙特内格罗", "PT", "Portugal", "葡萄牙", "Europe", "Prime Minister of Portugal", "葡萄牙总理", 9, 11],
  ["marcelo-rebelo-de-sousa", "Marcelo Rebelo de Sousa", "马塞洛·雷贝洛·德索萨", "PT", "Portugal", "葡萄牙", "Europe", "President of Portugal", "葡萄牙总统", 12, 8],
  ["petr-pavel", "Petr Pavel", "彼得·帕维尔", "CZ", "Czech Republic", "捷克", "Europe", "President of Czechia", "捷克总统", 13, 9],
  ["peter-pellegrini", "Peter Pellegrini", "彼得·佩莱格里尼", "SK", "Slovakia", "斯洛伐克", "Europe", "President of Slovakia", "斯洛伐克总统", 8, 10],
  ["robert-fico", "Robert Fico", "罗贝尔特·菲佐", "SK", "Slovakia", "斯洛伐克", "Europe", "Prime Minister of Slovakia", "斯洛伐克总理", 9, 14],
  ["nikusor-dan", "Nicușor Dan", "尼库绍尔·丹", "RO", "Romania", "罗马尼亚", "Europe", "President of Romania", "罗马尼亚总统", 11, 9],
  ["aleksandar-vucic", "Aleksandar Vučić", "亚历山大·武契奇", "RS", "Serbia", "塞尔维亚", "Europe", "President of Serbia", "塞尔维亚总统", 12, 16],
  ["edirama", "Edi Rama", "埃迪·拉马", "AL", "Albania", "阿尔巴尼亚", "Europe", "Prime Minister of Albania", "阿尔巴尼亚总理", 10, 9],
  ["zoran-milanovic", "Zoran Milanović", "佐兰·米拉诺维奇", "HR", "Croatia", "克罗地亚", "Europe", "President of Croatia", "克罗地亚总统", 9, 10],
  ["andrej-plenkovic", "Andrej Plenković", "安德烈·普连科维奇", "HR", "Croatia", "克罗地亚", "Europe", "Prime Minister of Croatia", "克罗地亚总理", 8, 11],
  ["milorad-dodik", "Milorad Dodik", "米洛拉德·多迪克", "BA", "Bosnia and Herzegovina", "波斯尼亚和黑塞哥维那", "Europe", "President of Republika Srpska", "塞族共和国总统", 5, 12],
  ["albin-kurti", "Albin Kurti", "阿尔宾·库尔蒂", "XK", "Kosovo", "科索沃", "Europe", "Prime Minister of Kosovo", "科索沃总理", 8, 9],
  ["vjosa-osmani", "Vjosa Osmani", "维约萨·奥斯马尼", "XK", "Kosovo", "科索沃", "Europe", "President of Kosovo", "科索沃总统", 9, 7],
  ["maia-sandu", "Maia Sandu", "玛雅·桑杜", "MD", "Moldova", "摩尔多瓦", "Europe", "President of Moldova", "摩尔多瓦总统", 12, 10],
  ["salome-zourabichvili", "Salome Zourabichvili", "萨洛梅·祖拉比什维利", "GE", "Georgia", "格鲁吉亚", "Europe", "Former President of Georgia", "格鲁吉亚前总统", 9, 11],
  ["mikheil-kavelashvili", "Mikheil Kavelashvili", "米哈伊尔·卡韦拉什维利", "GE", "Georgia", "格鲁吉亚", "Europe", "President of Georgia", "格鲁吉亚总统", 6, 12],
  ["ilham-aliyev", "Ilham Aliyev", "伊利哈姆·阿利耶夫", "AZ", "Azerbaijan", "阿塞拜疆", "Asia", "President of Azerbaijan", "阿塞拜疆总统", 10, 13],
  ["nikol-pashinyan", "Nikol Pashinyan", "尼科尔·帕希尼扬", "AM", "Armenia", "亚美尼亚", "Asia", "Prime Minister of Armenia", "亚美尼亚总理", 9, 11],
  ["gitanas-nauseda", "Gitanas Nausėda", "吉塔纳斯·瑙塞达", "LT", "Lithuania", "立陶宛", "Europe", "President of Lithuania", "立陶宛总统", 8, 6],
  ["edgars-rinkevics", "Edgars Rinkēvičs", "埃德加斯·林克维奇斯", "LV", "Latvia", "拉脱维亚", "Europe", "President of Latvia", "拉脱维亚总统", 7, 5],
  ["alar-karis", "Alar Karis", "阿拉尔·卡里斯", "EE", "Estonia", "爱沙尼亚", "Europe", "President of Estonia", "爱沙尼亚总统", 8, 5],
  ["kristen-michal", "Kristen Michal", "克里斯滕·米哈尔", "EE", "Estonia", "爱沙尼亚", "Europe", "Prime Minister of Estonia", "爱沙尼亚总理", 6, 7],
  ["nikolai-denkov", "Nikolay Denkov", "尼古拉·登科夫", "BG", "Bulgaria", "保加利亚", "Europe", "Former Prime Minister of Bulgaria", "保加利亚前总理", 6, 8],
  ["rosen-zhelyazkov", "Rosen Zhelyazkov", "罗森·热利亚兹科夫", "BG", "Bulgaria", "保加利亚", "Europe", "Prime Minister of Bulgaria", "保加利亚总理", 6, 8],
  ["rumen-radev", "Rumen Radev", "鲁门·拉德夫", "BG", "Bulgaria", "保加利亚", "Europe", "President of Bulgaria", "保加利亚总统", 9, 10],
  ["zoran-zaev", "Zoran Zaev", "佐兰·扎埃夫", "MK", "North Macedonia", "北马其顿", "Europe", "Former Prime Minister of North Macedonia", "北马其顿前总理", 5, 8],
  ["hristijan-mickoski", "Hristijan Mickoski", "赫里斯蒂扬·米茨科斯基", "MK", "North Macedonia", "北马其顿", "Europe", "Prime Minister of North Macedonia", "北马其顿总理", 6, 8],
  ["jakov-milovic", "Jakov Milović", "雅科夫·米洛维奇", "ME", "Montenegro", "黑山", "Europe", "President of Montenegro", "黑山总统", 6, 7],
];

// ---- Asia ----
const ASIA: Row[] = [
  ["kim-jong-un", "Kim Jong Un", "金正恩", "KP", "North Korea", "朝鲜", "Asia", "Supreme Leader of North Korea", "朝鲜最高领导人", 9, 31],
  ["tsai-ing-wen", "Tsai Ing-wen", "蔡英文", "TW", "Republic of China", "中华民国", "Asia", "Former Head of state · Republic of China", "中华民国前国家元首", 18, 22],
  ["ma-ying-jeou", "Ma Ying-jeou", "马英九", "TW", "Republic of China", "中华民国", "Asia", "Former Head of state · Republic of China", "中华民国前国家元首", 12, 19],
  ["wang-huning", "Wang Huning", "王沪宁", "CN", "China PR", "中华人民共和国", "Asia", "Chairman of the CPPCC", "全国政协主席", 12, 9],
  ["zhao-leji", "Zhao Leji", "赵乐际", "CN", "China PR", "中华人民共和国", "Asia", "Chairman of the NPC Standing Committee", "全国人大常委会委员长", 11, 8],
  ["cai-qi", "Cai Qi", "蔡奇", "CN", "China PR", "中华人民共和国", "Asia", "Member of the Politburo Standing Committee", "中央政治局常委", 10, 7],
  ["ding-xuexiang", "Ding Xuexiang", "丁薛祥", "CN", "China PR", "中华人民共和国", "Asia", "Vice Premier of China PR", "国务院副总理", 9, 6],
  ["li-xi", "Li Xi", "李希", "CN", "China PR", "中华人民共和国", "Asia", "Secretary of the Central Commission for Discipline Inspection", "中央纪委书记", 9, 7],
  ["hamad-bin-isa", "Hamad bin Isa Al Khalifa", "哈马德·本·伊萨·阿勒哈利法", "BH", "Bahrain", "巴林", "Asia", "King of Bahrain", "巴林国王", 7, 9],
  ["tamim-bin-hamad", "Tamim bin Hamad Al Thani", "塔米姆·本·哈马德·阿勒萨尼", "QA", "Qatar", "卡塔尔", "Asia", "Emir of Qatar", "卡塔尔埃米尔", 10, 9],
  ["haitham-bin-tariq", "Haitham bin Tariq", "海赛姆·本·塔里克", "OM", "Oman", "阿曼", "Asia", "Sultan of Oman", "阿曼苏丹", 8, 5],
  ["abdullah-ii", "Abdullah II", "阿卜杜拉二世", "JO", "Jordan", "约旦", "Asia", "King of Jordan", "约旦国王", 11, 10],
  ["bashar-al-assad", "Bashar al-Assad", "巴沙尔·阿萨德", "SY", "Syria", "叙利亚", "Asia", "Former President of Syria", "叙利亚前总统", 5, 28],
  ["ahmed-al-sharaa", "Ahmed al-Sharaa", "艾哈迈德·沙拉", "SY", "Syria", "叙利亚", "Asia", "President of Syria", "叙利亚总统", 8, 15],
  ["masoud-pezeshkian", "Masoud Pezeshkian", "马苏德·佩泽什基安", "IR", "Iran", "伊朗", "Asia", "President of Iran", "伊朗总统", 12, 18],
  ["ali-khamenei", "Ali Khamenei", "阿里·哈梅内伊", "IR", "Iran", "伊朗", "Asia", "Supreme Leader of Iran", "伊朗最高领袖", 8, 26],
  ["kassym-jomart-tokayev", "Kassym-Jomart Tokayev", "卡瑟姆若马尔特·托卡耶夫", "KZ", "Kazakhstan", "哈萨克斯坦", "Asia", "President of Kazakhstan", "哈萨克斯坦总统", 10, 11],
  ["shavkat-mirziyoyev", "Shavkat Mirziyoyev", "沙夫卡特·米尔济约耶夫", "UZ", "Uzbekistan", "乌兹别克斯坦", "Asia", "President of Uzbekistan", "乌兹别克斯坦总统", 9, 8],
  ["emomali-rahmon", "Emomali Rahmon", "埃莫马利·拉赫蒙", "TJ", "Tajikistan", "塔吉克斯坦", "Asia", "President of Tajikistan", "塔吉克斯坦总统", 7, 10],
  ["sadyr-japarov", "Sadyr Japarov", "萨德尔·扎帕罗夫", "KG", "Kyrgyzstan", "吉尔吉斯斯坦", "Asia", "President of Kyrgyzstan", "吉尔吉斯斯坦总统", 8, 9],
  ["serdar-berdimuhamedow", "Serdar Berdimuhamedow", "谢尔达尔·别尔德穆哈梅多夫", "TM", "Turkmenistan", "土库曼斯坦", "Asia", "President of Turkmenistan", "土库曼斯坦总统", 6, 9],
  ["sheikh-hasina", "Sheikh Hasina", "谢赫·哈西娜", "BD", "Bangladesh", "孟加拉国", "Asia", "Former Prime Minister of Bangladesh", "孟加拉国前总理", 9, 16],
  ["muhammad-yunus", "Muhammad Yunus", "穆罕默德·尤努斯", "BD", "Bangladesh", "孟加拉国", "Asia", "Chief Adviser of Bangladesh", "孟加拉国首席顾问", 11, 10],
  ["k-p-sharma-oli", "K. P. Sharma Oli", "卡德加·普拉萨德·夏尔马·奥利", "NP", "Nepal", "尼泊尔", "Asia", "Former Prime Minister of Nepal", "尼泊尔前总理", 6, 10],
  ["sushila-karki", "Sushila Karki", "苏希拉·卡尔基", "NP", "Nepal", "尼泊尔", "Asia", "Prime Minister of Nepal", "尼泊尔总理", 8, 7],
  ["ranil-wickremesinghe", "Ranil Wickremesinghe", "拉尼尔·维克勒马辛哈", "LK", "Sri Lanka", "斯里兰卡", "Asia", "Former President of Sri Lanka", "斯里兰卡前总统", 7, 12],
  ["anura-kumara-dissanayake", "Anura Kumara Dissanayake", "阿努拉·库马拉·迪萨纳亚克", "LK", "Sri Lanka", "斯里兰卡", "Asia", "President of Sri Lanka", "斯里兰卡总统", 10, 8],
  ["mohamed-muizzu", "Mohamed Muizzu", "穆罕默德·穆伊祖", "MV", "Maldives", "马尔代夫", "Asia", "President of the Maldives", "马尔代夫总统", 7, 9],
  ["thongloun-sisoulith", "Thongloun Sisoulith", "通伦·西苏里", "LA", "Laos", "老挝", "Asia", "General Secretary of Laos", "老挝人民革命党总书记", 7, 6],
  ["hun-manet", "Hun Manet", "洪玛奈", "KH", "Cambodia", "柬埔寨", "Asia", "Prime Minister of Cambodia", "柬埔寨首相", 8, 10],
  ["hun-sen", "Hun Sen", "洪森", "KH", "Cambodia", "柬埔寨", "Asia", "President of the Senate of Cambodia", "柬埔寨参议院主席", 7, 13],
  ["joko-widodo", "Joko Widodo", "佐科·维多多", "ID", "Indonesia", "印度尼西亚", "Asia", "Former President of Indonesia", "印度尼西亚前总统", 16, 14],
  ["megawati-sukarnoputri", "Megawati Sukarnoputri", "梅加瓦蒂·苏加诺普特丽", "ID", "Indonesia", "印度尼西亚", "Asia", "Former President of Indonesia", "印度尼西亚前总统", 9, 11],
  ["chan-o-cha", "Prayut Chan-o-cha", "巴育·占奥差", "TH", "Thailand", "泰国", "Asia", "Former Prime Minister of Thailand", "泰国前总理", 7, 13],
  ["paetongtarn-shinawatra", "Paetongtarn Shinawatra", "佩通坦·钦那瓦", "TH", "Thailand", "泰国", "Asia", "Former Prime Minister of Thailand", "泰国前总理", 8, 12],
  ["srettha-thavisin", "Srettha Thavisin", "赛塔·他威信", "TH", "Thailand", "泰国", "Asia", "Former Prime Minister of Thailand", "泰国前总理", 6, 10],
  ["jose-ramos-horta", "José Ramos-Horta", "若泽·拉莫斯·奥尔塔", "TL", "Timor-Leste", "东帝汶", "Asia", "President of Timor-Leste", "东帝汶总统", 7, 5],
  ["xanana-gusmao", "Xanana Gusmão", "沙纳纳·古斯芒", "TL", "Timor-Leste", "东帝汶", "Asia", "Prime Minister of Timor-Leste", "东帝汶总理", 6, 6],
  ["hassanal-bolkiah", "Hassanal Bolkiah", "哈桑纳尔·博尔基亚", "BN", "Brunei", "文莱", "Asia", "Sultan of Brunei", "文莱苏丹", 8, 7],
  ["ishaq-dar", "Ishaq Dar", "伊沙克·达尔", "PK", "Pakistan", "巴基斯坦", "Asia", "Deputy Prime Minister of Pakistan", "巴基斯坦副总理", 6, 9],
  ["shehbaz-sharif", "Shehbaz Sharif", "夏巴兹·谢里夫", "PK", "Pakistan", "巴基斯坦", "Asia", "Prime Minister of Pakistan", "巴基斯坦总理", 10, 14],
  ["asif-ali-zardari", "Asif Ali Zardari", "阿西夫·阿里·扎尔达里", "PK", "Pakistan", "巴基斯坦", "Asia", "President of Pakistan", "巴基斯坦总统", 7, 12],
  ["imran-khan", "Imran Khan", "伊姆兰·汗", "PK", "Pakistan", "巴基斯坦", "Asia", "Former Prime Minister of Pakistan", "巴基斯坦前总理", 18, 15],
  ["hassan-sheikh-mohamud", "Hassan Sheikh Mohamud", "哈桑·谢赫·马哈茂德", "SO", "Somalia", "索马里", "Africa", "President of Somalia", "索马里总统", 6, 9],
  ["mahmoud-abbas", "Mahmoud Abbas", "马哈茂德·阿巴斯", "PS", "Palestine", "巴勒斯坦", "Asia", "President of Palestine", "巴勒斯坦总统", 8, 14],
  ["yoweri-museveni", "Yoweri Museveni", "约韦里·穆塞韦尼", "UG", "Uganda", "乌干达", "Africa", "President of Uganda", "乌干达总统", 7, 12],
  ["paul-kagame", "Paul Kagame", "保罗·卡加梅", "RW", "Rwanda", "卢旺达", "Africa", "President of Rwanda", "卢旺达总统", 9, 11],
  ["felix-tshisekedi", "Félix Tshisekedi", "费利克斯·齐塞克迪", "CD", "DR Congo", "刚果（金）", "Africa", "President of DR Congo", "刚果（金）总统", 7, 12],
  ["denis-sassou-nguesso", "Denis Sassou Nguesso", "德尼·萨苏-恩格索", "CG", "Congo", "刚果（布）", "Africa", "President of Congo", "刚果（布）总统", 5, 9],
  ["ali-bongo", "Ali Bongo Ondimba", "阿里·邦戈·翁丁巴", "GA", "Gabon", "加蓬", "Africa", "Former President of Gabon", "加蓬前总统", 4, 10],
  ["brice-oligui-nguema", "Brice Oligui Nguema", "布里斯·奥利吉·恩圭马", "GA", "Gabon", "加蓬", "Africa", "President of Gabon", "加蓬总统", 7, 8],
  ["teodoro-obiang", "Teodoro Obiang Nguema", "特奥多罗·奥比昂·恩圭马", "GQ", "Equatorial Guinea", "赤道几内亚", "Africa", "President of Equatorial Guinea", "赤道几内亚总统", 4, 11],
  ["faustin-archange-touadera", "Faustin-Archange Touadéra", "福斯坦-阿尔尚热·图瓦德拉", "CF", "Central African Republic", "中非共和国", "Africa", "President of the Central African Republic", "中非共和国总统", 5, 8],
  ["mahamat-deby", "Mahamat Déby", "穆罕默德·代比", "TD", "Chad", "乍得", "Africa", "President of Chad", "乍得总统", 6, 9],
  ["ismael-omar-gueller", "Ismaïl Omar Guelleh", "伊斯梅尔·奥马尔·盖莱", "DJ", "Djibouti", "吉布提", "Africa", "President of Djibouti", "吉布提总统", 5, 8],
  ["abiy-ahmed", "Abiy Ahmed", "阿比·艾哈迈德", "ET", "Ethiopia", "埃塞俄比亚", "Africa", "Prime Minister of Ethiopia", "埃塞俄比亚总理", 10, 13],
  ["sahle-work-zewde", "Sahle-Work Zewde", "萨赫勒-沃克·祖德", "ET", "Ethiopia", "埃塞俄比亚", "Africa", "Former President of Ethiopia", "埃塞俄比亚前总统", 7, 6],
  ["taye-atske-selassie", "Taye Atske Selassie", "塔耶·阿茨克·塞拉西", "ET", "Ethiopia", "埃塞俄比亚", "Africa", "President of Ethiopia", "埃塞俄比亚总统", 6, 7],
  ["isaias-afwerki", "Isaias Afwerki", "伊萨亚斯·阿费沃基", "ER", "Eritrea", "厄立特里亚", "Africa", "President of Eritrea", "厄立特里亚总统", 4, 10],
  ["salva-kiir", "Salva Kiir Mayardit", "萨尔瓦·基尔·马亚尔迪特", "SS", "South Sudan", "南苏丹", "Africa", "President of South Sudan", "南苏丹总统", 5, 11],
  ["john-mahama", "John Mahama", "约翰·马哈马", "GH", "Ghana", "加纳", "Africa", "President of Ghana", "加纳总统", 10, 9],
  ["hakainde-hichilema", "Hakainde Hichilema", "哈凯恩德·希奇莱马", "ZM", "Zambia", "赞比亚", "Africa", "President of Zambia", "赞比亚总统", 8, 9],
  ["irfaan-ali", "Irfaan Ali", "伊尔凡·阿里", "GY", "Guyana", "圭亚那", "South America", "President of Guyana", "圭亚那总统", 8, 7],
  ["luis-arce", "Luis Arce", "路易斯·阿尔塞", "BO", "Bolivia", "玻利维亚", "South America", "Former President of Bolivia", "玻利维亚前总统", 7, 11],
  ["rodrigo-paz", "Rodrigo Paz", "罗德里戈·帕斯", "BO", "Bolivia", "玻利维亚", "South America", "President of Bolivia", "玻利维亚总统", 7, 8],
  ["santiago-pena", "Santiago Peña", "圣地亚哥·培尼亚", "PY", "Paraguay", "巴拉圭", "South America", "President of Paraguay", "巴拉圭总统", 8, 9],
  ["yamandu-orsi", "Yamandú Orsi", "亚曼杜·奥尔西", "UY", "Uruguay", "乌拉圭", "South America", "President of Uruguay", "乌拉圭总统", 8, 7],
  ["nicolas-maduro", "Nicolás Maduro", "尼古拉斯·马杜罗", "VE", "Venezuela", "委内瑞拉", "South America", "President of Venezuela", "委内瑞拉总统", 9, 27],
  ["maria-corina-machado", "María Corina Machado", "玛丽亚·科丽娜·马查多", "VE", "Venezuela", "委内瑞拉", "South America", "Opposition Leader of Venezuela", "委内瑞拉反对派领袖", 16, 9],
  ["edmundo-gonzalez", "Edmundo González", "埃德蒙多·冈萨雷斯", "VE", "Venezuela", "委内瑞拉", "South America", "Opposition Candidate of Venezuela", "委内瑞拉反对派候选人", 11, 8],
  ["daniel-ortega", "Daniel Ortega", "丹尼尔·奥尔特加", "NI", "Nicaragua", "尼加拉瓜", "North America", "President of Nicaragua", "尼加拉瓜总统", 5, 16],
  ["nayib-bukele", "Nayib Bukele", "纳伊布·布克莱", "SV", "El Salvador", "萨尔瓦多", "North America", "President of El Salvador", "萨尔瓦多总统", 17, 12],
  ["bernardo-arevalo", "Bernardo Arévalo", "贝尔纳多·阿雷瓦洛", "GT", "Guatemala", "危地马拉", "North America", "President of Guatemala", "危地马拉总统", 9, 10],
  ["xiomara-castro", "Xiomara Castro", "希奥玛拉·卡斯特罗", "HN", "Honduras", "洪都拉斯", "North America", "President of Honduras", "洪都拉斯总统", 8, 11],
  ["nasry-asfura", "Nasry Asfura", "纳斯里·阿斯富拉", "HN", "Honduras", "洪都拉斯", "North America", "President-elect of Honduras", "洪都拉斯当选总统", 7, 8],
  ["laurent-saint-cyr", "Laurent Saint-Cyr", "洛朗·圣西尔", "HT", "Haiti", "海地", "North America", "President of Haiti", "海地总统", 5, 9],
  ["luis-abinader", "Luis Abinader", "路易斯·阿比纳德尔", "DO", "Dominican Republic", "多米尼加", "North America", "President of the Dominican Republic", "多米尼加总统", 9, 8],
  ["miguel-diaz-canel", "Miguel Díaz-Canel", "米格尔·迪亚斯-卡内尔", "CU", "Cuba", "古巴", "North America", "President of Cuba", "古巴总统", 6, 14],
  ["andrew-holness", "Andrew Holness", "安德鲁·霍尔尼斯", "JM", "Jamaica", "牙买加", "North America", "Prime Minister of Jamaica", "牙买加总理", 8, 8],
  ["mia-mottley", "Mia Mottley", "米娅·莫特利", "BB", "Barbados", "巴巴多斯", "North America", "Prime Minister of Barbados", "巴巴多斯总理", 10, 6],
  ["philip-davis", "Philip Davis", "菲利普·戴维斯", "BS", "Bahamas", "巴哈马", "North America", "Prime Minister of the Bahamas", "巴哈马总理", 6, 7],
  ["gaston-browne", "Gaston Browne", "加斯顿·布朗", "AG", "Antigua and Barbuda", "安提瓜和巴布达", "North America", "Prime Minister of Antigua and Barbuda", "安提瓜和巴布达总理", 5, 6],
  ["ralph-gonsalves", "Ralph Gonsalves", "拉尔夫·冈萨维斯", "VC", "Saint Vincent and the Grenadines", "圣文森特和格林纳丁斯", "North America", "Prime Minister of Saint Vincent", "圣文森特总理", 5, 6],
  ["keith-mitchell", "Keith Mitchell", "基思·米切尔", "GD", "Grenada", "格林纳达", "North America", "Former Prime Minister of Grenada", "格林纳达前总理", 4, 6],
  ["dickon-mitchell", "Dickon Mitchell", "迪肯·米切尔", "GD", "Grenada", "格林纳达", "North America", "Prime Minister of Grenada", "格林纳达总理", 5, 5],
  ["terrance-drew", "Terrance Drew", "特伦斯·德鲁", "KN", "Saint Kitts and Nevis", "圣基茨和尼维斯", "North America", "Prime Minister of Saint Kitts and Nevis", "圣基茨和尼维斯总理", 5, 5],
  ["philip-j-pierre", "Philip J. Pierre", "菲利普·J·皮埃尔", "LC", "Saint Lucia", "圣卢西亚", "North America", "Prime Minister of Saint Lucia", "圣卢西亚总理", 5, 5],
];

export const LEADERS_PART2 = build([...EUROPE, ...ASIA]);


// ---- Africa (clean: no duplicates of parts 1-2, no deceased) ----
const AFRICA2: Row[] = [
  ["macky-sall", "Macky Sall", "麦基·萨勒", "SN", "Senegal", "塞内加尔", "Africa", "Former President of Senegal", "塞内加尔前总统", 7, 10],
  ["bassirou-diomaye-faye", "Bassirou Diomaye Faye", "巴西鲁·迪奥马耶·法耶", "SN", "Senegal", "塞内加尔", "Africa", "President of Senegal", "塞内加尔总统", 9, 8],
  ["alassane-ouattara", "Alassane Ouattara", "阿拉萨内·瓦塔拉", "CI", "Côte d'Ivoire", "科特迪瓦", "Africa", "President of Côte d'Ivoire", "科特迪瓦总统", 8, 10],
  ["faure-gnassingbe", "Faure Gnassingbé", "福雷·纳辛贝", "TG", "Togo", "多哥", "Africa", "President of Togo", "多哥总统", 5, 9],
  ["patrice-talon", "Patrice Talon", "帕特里斯·塔隆", "BJ", "Benin", "贝宁", "Africa", "President of Benin", "贝宁总统", 7, 8],
  ["george-weah", "George Weah", "乔治·维阿", "LR", "Liberia", "利比里亚", "Africa", "Former President of Liberia", "利比里亚前总统", 8, 7],
  ["joseph-boakai", "Joseph Boakai", "约瑟夫·博阿凯", "LR", "Liberia", "利比里亚", "Africa", "President of Liberia", "利比里亚总统", 7, 8],
  ["ellen-johnson-sirleaf", "Ellen Johnson Sirleaf", "埃伦·约翰逊·瑟利夫", "LR", "Liberia", "利比里亚", "Africa", "Former President of Liberia", "利比里亚前总统", 10, 5],
  ["julius-maada-bio", "Julius Maada Bio", "朱利叶斯·马达·比奥", "SL", "Sierra Leone", "塞拉利昂", "Africa", "President of Sierra Leone", "塞拉利昂总统", 6, 9],
  ["umaro-sissoco-embalo", "Umaro Sissoco Embaló", "乌马罗·西索科·恩巴洛", "GW", "Guinea-Bissau", "几内亚比绍", "Africa", "President of Guinea-Bissau", "几内亚比绍总统", 5, 8],
  ["mamady-doumbouya", "Mamady Doumbouya", "马马迪·敦布亚", "GN", "Guinea", "几内亚", "Africa", "President of Guinea", "几内亚总统", 6, 9],
  ["alpha-conde", "Alpha Condé", "阿尔法·孔戴", "GN", "Guinea", "几内亚", "Africa", "Former President of Guinea", "几内亚前总统", 5, 11],
  ["ibrahim-traore", "Ibrahim Traoré", "易卜拉欣·特拉奥雷", "BF", "Burkina Faso", "布基纳法索", "Africa", "President of Burkina Faso", "布基纳法索总统", 8, 9],
  ["assimi-goita", "Assimi Goïta", "阿西米·戈伊塔", "ML", "Mali", "马里", "Africa", "President of Mali", "马里总统", 6, 10],
  ["abdourahamane-tiani", "Abdourahamane Tiani", "阿卜杜拉哈曼·蒂亚尼", "NE", "Niger", "尼日尔", "Africa", "President of Niger", "尼日尔总统", 5, 10],
  ["mohamed-bazoum", "Mohamed Bazoum", "穆罕默德·巴祖姆", "NE", "Niger", "尼日尔", "Africa", "Former President of Niger", "尼日尔前总统", 6, 8],
  ["joao-lourenco", "João Lourenço", "若昂·洛伦索", "AO", "Angola", "安哥拉", "Africa", "President of Angola", "安哥拉总统", 7, 10],
  ["filipe-nyusi", "Filipe Nyusi", "菲利佩·纽西", "MZ", "Mozambique", "莫桑比克", "Africa", "Former President of Mozambique", "莫桑比克前总统", 6, 9],
  ["daniel-chapo", "Daniel Chapo", "丹尼尔·查波", "MZ", "Mozambique", "莫桑比克", "Africa", "President of Mozambique", "莫桑比克总统", 7, 8],
  ["emmerson-mnangagwa", "Emmerson Mnangagwa", "埃默森·姆南加古瓦", "ZW", "Zimbabwe", "津巴布韦", "Africa", "President of Zimbabwe", "津巴布韦总统", 6, 12],
  ["mokgweetsi-masisi", "Mokgweetsi Masisi", "莫克维齐·马西西", "BW", "Botswana", "博茨瓦纳", "Africa", "Former President of Botswana", "博茨瓦纳前总统", 6, 8],
  ["duma-boko", "Duma Boko", "杜马·博科", "BW", "Botswana", "博茨瓦纳", "Africa", "President of Botswana", "博茨瓦纳总统", 8, 6],
  ["netumbo-nandi-ndaitwah", "Netumbo Nandi-Ndaitwah", "内通博·南迪-恩代特瓦", "NA", "Namibia", "纳米比亚", "Africa", "President of Namibia", "纳米比亚总统", 8, 6],
  ["samia-suluhu-hassan", "Samia Suluhu Hassan", "萨米娅·苏卢胡·哈桑", "TZ", "Tanzania", "坦桑尼亚", "Africa", "President of Tanzania", "坦桑尼亚总统", 9, 9],
  ["jakaya-kikwete", "Jakaya Kikwete", "贾卡亚·基奎特", "TZ", "Tanzania", "坦桑尼亚", "Africa", "Former President of Tanzania", "坦桑尼亚前总统", 8, 7],
  ["andry-rajoelina", "Andry Rajoelina", "安德里·拉乔利纳", "MG", "Madagascar", "马达加斯加", "Africa", "Former President of Madagascar", "马达加斯加前总统", 6, 11],
  ["michael-randrianirina", "Michael Randrianirina", "迈克尔·兰德里亚尼里纳", "MG", "Madagascar", "马达加斯加", "Africa", "President of Madagascar", "马达加斯加总统", 6, 8],
  ["wavel-ramkalawan", "Wavel Ramkalawan", "韦维尔·拉姆卡拉旺", "SC", "Seychelles", "塞舌尔", "Africa", "President of Seychelles", "塞舌尔总统", 6, 6],
  ["prithvirajsing-roopun", "Prithvirajsing Roopun", "普里特维拉杰辛格·鲁蓬", "MU", "Mauritius", "毛里求斯", "Africa", "President of Mauritius", "毛里求斯总统", 6, 6],
  ["pravind-jugnauth", "Pravind Jugnauth", "普拉温德·贾格纳特", "MU", "Mauritius", "毛里求斯", "Africa", "Former Prime Minister of Mauritius", "毛里求斯前总理", 6, 8],
  ["navin-ramgoolam", "Navin Ramgoolam", "纳文·拉姆古兰", "MU", "Mauritius", "毛里求斯", "Africa", "Prime Minister of Mauritius", "毛里求斯总理", 7, 7],
  ["azali-assoumani", "Azali Assoumani", "阿扎利·阿苏马尼", "KM", "Comoros", "科摩罗", "Africa", "President of Comoros", "科摩罗总统", 5, 8],
  ["paul-biya", "Paul Biya", "保罗·比亚", "CM", "Cameroon", "喀麦隆", "Africa", "President of Cameroon", "喀麦隆总统", 6, 14],
  ["issa-tchiroma-bakary", "Issa Tchiroma Bakary", "伊萨·奇罗马·巴卡里", "CM", "Cameroon", "喀麦隆", "Africa", "Opposition Candidate of Cameroon", "喀麦隆反对派候选人", 7, 7],
  ["joseph-kabila", "Joseph Kabila", "约瑟夫·卡比拉", "CD", "DR Congo", "刚果（金）", "Africa", "Former President of DR Congo", "刚果（金）前总统", 6, 12],
  ["moise-katumbi", "Moïse Katumbi", "摩西·卡图姆比", "CD", "DR Congo", "刚果（金）", "Africa", "Opposition Leader of DR Congo", "刚果（金）反对派领袖", 8, 8],
  ["yemi-osinbajo", "Yemi Osinbajo", "耶米·奥辛巴乔", "NG", "Nigeria", "尼日利亚", "Africa", "Former Vice President of Nigeria", "尼日利亚前副总统", 8, 7],
  ["atiku-abubakar", "Atiku Abubakar", "阿提库·阿布巴卡尔", "NG", "Nigeria", "尼日利亚", "Africa", "Former Vice President of Nigeria", "尼日利亚前副总统", 7, 11],
  ["peter-obi", "Peter Obi", "彼得·奥比", "NG", "Nigeria", "尼日利亚", "Africa", "Former Governor of Anambra", "阿南布拉州前州长", 11, 8],
  ["goodluck-jonathan", "Goodluck Jonathan", "古德勒克·乔纳森", "NG", "Nigeria", "尼日利亚", "Africa", "Former President of Nigeria", "尼日利亚前总统", 9, 10],
  ["omar-al-bashir", "Omar al-Bashir", "奥马尔·巴希尔", "SD", "Sudan", "苏丹", "Africa", "Former President of Sudan", "苏丹前总统", 4, 18],
  ["abdel-fattah-al-burhan", "Abdel Fattah al-Burhan", "阿卜杜勒·法塔赫·布尔汉", "SD", "Sudan", "苏丹", "Africa", "President of Sudan", "苏丹总统", 6, 13],
  ["mohamed-hamdan-dagalo", "Mohamed Hamdan Dagalo", "穆罕默德·哈姆丹·达加洛", "SD", "Sudan", "苏丹", "Africa", "Leader of the Rapid Support Forces", "快速支援部队领导人", 3, 16],
  ["bobi-wine", "Bobi Wine", "博比·瓦因", "UG", "Uganda", "乌干达", "Africa", "Opposition Leader of Uganda", "乌干达反对派领袖", 10, 8],
  ["kizza-besigye", "Kizza Besigye", "基扎·贝西杰", "UG", "Uganda", "乌干达", "Africa", "Opposition Leader of Uganda", "乌干达反对派领袖", 7, 9],
  ["uhuru-kenyatta", "Uhuru Kenyatta", "乌胡鲁·肯雅塔", "KE", "Kenya", "肯尼亚", "Africa", "Former President of Kenya", "肯尼亚前总统", 9, 12],
  ["nana-akufo-addo", "Nana Akufo-Addo", "纳纳·阿库福-阿多", "GH", "Ghana", "加纳", "Africa", "Former President of Ghana", "加纳前总统", 6, 11],
];

// ---- Oceania ----
const OCEANIA: Row[] = [
  ["peter-dutton", "Peter Dutton", "彼得·达顿", "AU", "Australia", "澳大利亚", "Oceania", "Former Leader of the Opposition of Australia", "澳大利亚前反对党领袖", 10, 18],
  ["sussan-ley", "Sussan Ley", "苏珊·利", "AU", "Australia", "澳大利亚", "Oceania", "Leader of the Opposition of Australia", "澳大利亚反对党领袖", 9, 12],
  ["chris-minns", "Chris Minns", "克里斯·明斯", "AU", "Australia", "澳大利亚", "Oceania", "Premier of New South Wales", "新南威尔士州州长", 8, 7],
  ["jacinta-allan", "Jacinta Allan", "贾辛塔·艾伦", "AU", "Australia", "澳大利亚", "Oceania", "Premier of Victoria", "维多利亚州州长", 7, 8],
  ["chris-hipkins", "Chris Hipkins", "克里斯·希普金斯", "NZ", "New Zealand", "新西兰", "Oceania", "Former Prime Minister of New Zealand", "新西兰前总理", 9, 11],
  ["jacinda-ardern", "Jacinda Ardern", "杰辛达·阿德恩", "NZ", "New Zealand", "新西兰", "Oceania", "Former Prime Minister of New Zealand", "新西兰前总理", 16, 10],
  ["sitiveni-rabuka", "Sitiveni Rabuka", "西蒂韦尼·拉布卡", "FJ", "Fiji", "斐济", "Oceania", "Prime Minister of Fiji", "斐济总理", 7, 6],
  ["james-marape", "James Marape", "詹姆斯·马拉佩", "PG", "Papua New Guinea", "巴布亚新几内亚", "Oceania", "Prime Minister of Papua New Guinea", "巴布亚新几内亚总理", 6, 8],
  ["manasseh-sogavare", "Manasseh Sogavare", "马纳塞·索加瓦雷", "SB", "Solomon Islands", "所罗门群岛", "Oceania", "Former Prime Minister of Solomon Islands", "所罗门群岛前总理", 5, 7],
  ["jeremiah-manele", "Jeremiah Manele", "杰里迈亚·马内莱", "SB", "Solomon Islands", "所罗门群岛", "Oceania", "Prime Minister of Solomon Islands", "所罗门群岛总理", 5, 6],
  ["charlot-salwai", "Charlot Salwai", "夏洛特·萨尔维", "VU", "Vanuatu", "瓦努阿图", "Oceania", "Prime Minister of Vanuatu", "瓦努阿图总理", 5, 6],
  ["feleti-teo", "Feleti Teo", "费莱蒂·特奥", "TV", "Tuvalu", "图瓦卢", "Oceania", "Prime Minister of Tuvalu", "图瓦卢总理", 5, 4],
  ["mark-brown", "Mark Brown", "马克·布朗", "CK", "Cook Islands", "库克群岛", "Oceania", "Prime Minister of the Cook Islands", "库克群岛总理", 5, 5],
  ["taneti-maamau", "Taneti Maamau", "塔内蒂·马茂", "KI", "Kiribati", "基里巴斯", "Oceania", "President of Kiribati", "基里巴斯总统", 5, 6],
  ["david-adeang", "David Adeang", "大卫·阿迪昂", "NR", "Nauru", "瑙鲁", "Oceania", "President of Nauru", "瑙鲁总统", 4, 5],
  ["surangel-whipps", "Surangel Whipps Jr.", "苏兰格尔·惠普斯", "PW", "Palau", "帕劳", "Oceania", "President of Palau", "帕劳总统", 5, 5],
  ["wesley-simina", "Wesley Simina", "韦斯利·西米纳", "FM", "Micronesia", "密克罗尼西亚", "Oceania", "President of Micronesia", "密克罗尼西亚总统", 4, 5],
  ["hilda-heine", "Hilda Heine", "希尔达·海妮", "MH", "Marshall Islands", "马绍尔群岛", "Oceania", "President of the Marshall Islands", "马绍尔群岛总统", 5, 4],
  ["kausea-natano", "Kausea Natano", "考塞亚·纳塔诺", "TV", "Tuvalu", "图瓦卢", "Oceania", "Former Prime Minister of Tuvalu", "图瓦卢前总理", 4, 5],
];

// ---- International / regional organizations (subjects = current top leader) ----
const ORGS: Row[] = [
  ["antonio-guterres", "António Guterres", "安东尼奥·古特雷斯", "UN", "United Nations", "联合国", "Global", "Secretary-General of the United Nations", "联合国秘书长", 29, 18],
  ["tedros-adhanom", "Tedros Adhanom Ghebreyesus", "谭德塞", "UN", "World Health Organization", "世界卫生组织", "Global", "Director-General of the WHO", "世界卫生组织总干事", 18, 15],
  ["rafael-grossi", "Rafael Grossi", "拉斐尔·格罗西", "UN", "International Atomic Energy Agency", "国际原子能机构", "Global", "Director General of the IAEA", "国际原子能机构总干事", 12, 9],
  ["ajay-banga", "Ajay Banga", "阿贾伊·班加", "UN", "World Bank", "世界银行", "Global", "President of the World Bank", "世界银行行长", 14, 10],
  ["kristalina-georgieva", "Kristalina Georgieva", "克里斯塔利娜·格奥尔基耶娃", "UN", "International Monetary Fund", "国际货币基金组织", "Global", "Managing Director of the IMF", "国际货币基金组织总裁", 13, 9],
  ["ngozi-okonjo-iweala", "Ngozi Okonjo-Iweala", "恩戈齐·奥孔乔-伊韦阿拉", "UN", "World Trade Organization", "世界贸易组织", "Global", "Director-General of the WTO", "世界贸易组织总干事", 15, 8],
  ["eduardo-pedrosa", "Eduardo Pedrosa", "爱德华多·佩德罗萨", "UN", "Asia-Pacific Economic Cooperation", "亚太经合组织", "Global", "Executive Director of APEC", "亚太经合组织执行主任", 7, 5],
  ["haitham-al-ghais", "Haitham al-Ghais", "海赛姆·盖斯", "UN", "OPEC", "石油输出国组织", "Global", "Secretary General of OPEC", "石油输出国组织秘书长", 7, 8],
  ["gianni-infantino", "Gianni Infantino", "詹尼·因凡蒂诺", "UN", "FIFA", "国际足联", "Global", "President of FIFA", "国际足联主席", 12, 16],
  ["thomas-bach", "Thomas Bach", "托马斯·巴赫", "UN", "International Olympic Committee", "国际奥委会", "Global", "Former President of the IOC", "国际奥委会前主席", 10, 9],
  ["kirsty-coventry", "Kirsty Coventry", "柯丝蒂·考文垂", "UN", "International Olympic Committee", "国际奥委会", "Global", "President of the IOC", "国际奥委会主席", 11, 7],
  ["kaja-kallas", "Kaja Kallas", "卡娅·卡拉斯", "EU", "European Union", "欧盟", "Regional", "High Representative of the EU", "欧盟外交与安全政策高级代表", 12, 10],
  ["mark-rutte", "Mark Rutte", "马克·吕特", "EU", "NATO", "北约", "Regional", "Secretary General of NATO", "北约秘书长", 15, 12],
  ["jens-stoltenberg", "Jens Stoltenberg", "延斯·斯托尔滕贝格", "EU", "NATO", "北约", "Regional", "Former Secretary General of NATO", "北约前秘书长", 12, 10],
  ["spiros-kapralos", "Spiros Kapralos", "斯皮罗斯·卡普拉洛斯", "EU", "European Olympic Committees", "欧洲奥委会", "Regional", "President of the EOC", "欧洲奥委会主席", 6, 4],
  ["randhir-singh", "Randhir Singh", "兰迪尔·辛格", "UN", "Olympic Council of Asia", "亚洲奥林匹克理事会", "Regional", "President of the OCA", "亚洲奥林匹克理事会主席", 6, 5],
  ["mustapha-berraf", "Mustapha Berraf", "穆斯塔法·贝拉夫", "UN", "Association of National Olympic Committees of Africa", "非洲国家奥委会协会", "Regional", "President of ANOCA", "非洲国家奥委会协会主席", 5, 4],
  ["hussein-al-mussallam", "Husain Al-Musallam", "侯赛因·穆萨拉姆", "UN", "World Aquatics", "世界泳联", "Global", "President of World Aquatics", "世界泳联主席", 5, 6],
  ["sebastian-coe", "Sebastian Coe", "塞巴斯蒂安·科", "UN", "World Athletics", "世界田联", "Global", "President of World Athletics", "世界田联主席", 9, 6],
  ["salman-bin-ebrahim-al-khalifa", "Salman bin Ebrahim Al Khalifa", "萨勒曼·本·易卜拉欣·阿勒哈利法", "UN", "Asian Football Confederation", "亚足联", "Global", "President of the AFC", "亚足联主席", 7, 8],
  ["aleksander-ceferin", "Aleksander Čeferin", "亚历山大·切费林", "UN", "UEFA", "欧足联", "Regional", "President of UEFA", "欧足联主席", 8, 9],
  ["neville-trotman", "Neville Trotman", "内维尔·特罗特曼", "UN", "Panam Sports", "泛美体育组织", "Regional", "President of Panam Sports", "泛美体育组织主席", 4, 4],
];

export const LEADERS_PART3 = build([...AFRICA2, ...OCEANIA, ...ORGS]);

// ---- United States: Congress, governors, mayors, former cabinet ----
const US2: Row[] = [
  ["mitch-mcconnell", "Mitch McConnell", "米奇·麦康奈尔", "US", "United States", "美国", "North America", "United States Senator · Kentucky", "美国参议员 · 肯塔基州", 13, 25],
  ["lindsey-graham", "Lindsey Graham", "林赛·格雷厄姆", "US", "United States", "美国", "North America", "United States Senator · South Carolina", "美国参议员 · 南卡罗来纳州", 12, 20],
  ["rand-paul", "Rand Paul", "兰德·保罗", "US", "United States", "美国", "North America", "United States Senator · Kentucky", "美国参议员 · 肯塔基州", 15, 17],
  ["josh-hawley", "Josh Hawley", "乔什·霍利", "US", "United States", "美国", "North America", "United States Senator · Missouri", "美国参议员 · 密苏里州", 11, 19],
  ["tom-cotton", "Tom Cotton", "汤姆·科顿", "US", "United States", "美国", "North America", "United States Senator · Arkansas", "美国参议员 · 阿肯色州", 10, 16],
  ["susan-collins", "Susan Collins", "苏珊·柯林斯", "US", "United States", "美国", "North America", "United States Senator · Maine", "美国参议员 · 缅因州", 12, 12],
  ["lisa-murkowski", "Lisa Murkowski", "丽莎·穆尔科斯基", "US", "United States", "美国", "North America", "United States Senator · Alaska", "美国参议员 · 阿拉斯加州", 13, 11],
  ["amy-klobuchar", "Amy Klobuchar", "艾米·克洛布彻", "US", "United States", "美国", "North America", "United States Senator · Minnesota", "美国参议员 · 明尼苏达州", 14, 10],
  ["cory-booker", "Cory Booker", "科里·布克", "US", "United States", "美国", "North America", "United States Senator · New Jersey", "美国参议员 · 新泽西州", 15, 12],
  ["raphael-warnock", "Raphael Warnock", "拉斐尔·沃诺克", "US", "United States", "美国", "North America", "United States Senator · Georgia", "美国参议员 · 佐治亚州", 16, 10],
  ["jon-ossoff", "Jon Ossoff", "乔恩·奥索夫", "US", "United States", "美国", "North America", "United States Senator · Georgia", "美国参议员 · 佐治亚州", 14, 11],
  ["mark-kelly", "Mark Kelly", "马克·凯利", "US", "United States", "美国", "North America", "United States Senator · Arizona", "美国参议员 · 亚利桑那州", 15, 10],
  ["adam-schiff", "Adam Schiff", "亚当·希夫", "US", "United States", "美国", "North America", "United States Senator · California", "美国参议员 · 加利福尼亚州", 13, 16],
  ["alex-padilla", "Alex Padilla", "亚历克斯·帕迪利亚", "US", "United States", "美国", "North America", "United States Senator · California", "美国参议员 · 加利福尼亚州", 12, 9],
  ["tammy-duckworth", "Tammy Duckworth", "塔米·达克沃斯", "US", "United States", "美国", "North America", "United States Senator · Illinois", "美国参议员 · 伊利诺伊州", 13, 9],
  ["dick-durbin", "Dick Durbin", "迪克·德宾", "US", "United States", "美国", "North America", "United States Senator · Illinois", "美国参议员 · 伊利诺伊州", 11, 11],
  ["john-fetterman", "John Fetterman", "约翰·费特曼", "US", "United States", "美国", "North America", "United States Senator · Pennsylvania", "美国参议员 · 宾夕法尼亚州", 14, 14],
  ["dave-mccormick", "Dave McCormick", "戴夫·麦考密克", "US", "United States", "美国", "North America", "United States Senator · Pennsylvania", "美国参议员 · 宾夕法尼亚州", 10, 12],
  ["rick-scott", "Rick Scott", "里克·斯科特", "US", "United States", "美国", "North America", "United States Senator · Florida", "美国参议员 · 佛罗里达州", 11, 15],
  ["katie-britt", "Katie Britt", "凯蒂·布里特", "US", "United States", "美国", "North America", "United States Senator · Alabama", "美国参议员 · 阿拉巴马州", 9, 10],
  ["marsha-blackburn", "Marsha Blackburn", "玛莎·布莱克本", "US", "United States", "美国", "North America", "United States Senator · Tennessee", "美国参议员 · 田纳西州", 10, 13],
  ["sarah-huckabee-sanders", "Sarah Huckabee Sanders", "莎拉·赫卡比·桑德斯", "US", "United States", "美国", "North America", "Governor of Arkansas", "阿肯色州州长", 12, 16],
  ["brian-kemp", "Brian Kemp", "布莱恩·肯普", "US", "United States", "美国", "North America", "Governor of Georgia", "佐治亚州州长", 13, 12],
  ["henry-mcmaster", "Henry McMaster", "亨利·麦克马斯特", "US", "United States", "美国", "North America", "Governor of South Carolina", "南卡罗来纳州州长", 10, 10],
  ["bill-lee", "Bill Lee", "比尔·李", "US", "United States", "美国", "North America", "Governor of Tennessee", "田纳西州州长", 11, 11],
  ["tate-reeves", "Tate Reeves", "泰特·里夫斯", "US", "United States", "美国", "North America", "Governor of Mississippi", "密西西比州州长", 9, 12],
  ["kay-ivey", "Kay Ivey", "凯·艾维", "US", "United States", "美国", "North America", "Governor of Alabama", "阿拉巴马州州长", 10, 10],
  ["kevin-stitt", "Kevin Stitt", "凯文·斯蒂特", "US", "United States", "美国", "North America", "Governor of Oklahoma", "俄克拉荷马州州长", 9, 12],
  ["spencer-cox", "Spencer Cox", "斯宾塞·考克斯", "US", "United States", "美国", "North America", "Governor of Utah", "犹他州州长", 10, 9],
  ["brad-little", "Brad Little", "布拉德·利特尔", "US", "United States", "美国", "North America", "Governor of Idaho", "爱达荷州州长", 8, 9],
  ["mark-gordon", "Mark Gordon", "马克·戈登", "US", "United States", "美国", "North America", "Governor of Wyoming", "怀俄明州州长", 8, 8],
  ["eric-adams", "Eric Adams", "埃里克·亚当斯", "US", "United States", "美国", "North America", "Former Mayor of New York City", "纽约市前市长", 9, 18],
  ["karen-bass", "Karen Bass", "卡伦·巴斯", "US", "United States", "美国", "North America", "Mayor of Los Angeles", "洛杉矶市长", 10, 12],
  ["brandon-johnson", "Brandon Johnson", "布兰登·约翰逊", "US", "United States", "美国", "North America", "Mayor of Chicago", "芝加哥市长", 8, 13],
  ["muriel-bowser", "Muriel Bowser", "穆丽尔·鲍泽", "US", "United States", "美国", "North America", "Mayor of Washington, D.C.", "华盛顿特区市长", 9, 10],
  ["michelle-wu", "Michelle Wu", "米歇尔·吴", "US", "United States", "美国", "North America", "Mayor of Boston", "波士顿市长", 11, 8],
  ["daniel-lurie", "Daniel Lurie", "丹尼尔·卢里", "US", "United States", "美国", "North America", "Mayor of San Francisco", "旧金山市长", 9, 8],
];

// ---- Latin America / Middle East / Asia: former leaders & opposition ----
const WORLD2: Row[] = [
  ["jair-bolsonaro", "Jair Bolsonaro", "雅伊尔·博索纳罗", "BR", "Brazil", "巴西", "South America", "Former President of Brazil", "巴西前总统", 19, 29],
  ["dilma-rousseff", "Dilma Rousseff", "迪尔玛·罗塞夫", "BR", "Brazil", "巴西", "South America", "Former President of Brazil", "巴西前总统", 14, 20],
  ["mauricio-macri", "Mauricio Macri", "毛里西奥·马克里", "AR", "Argentina", "阿根廷", "South America", "Former President of Argentina", "阿根廷前总统", 12, 18],
  ["alberto-fernandez", "Alberto Fernández", "阿尔韦托·费尔南德斯", "AR", "Argentina", "阿根廷", "South America", "Former President of Argentina", "阿根廷前总统", 8, 19],
  ["cristina-fernandez-de-kirchner", "Cristina Fernández de Kirchner", "克里斯蒂娜·费尔南德斯·德基什内尔", "AR", "Argentina", "阿根廷", "South America", "Former President of Argentina", "阿根廷前总统", 13, 21],
  ["victoria-villarruel", "Victoria Villarruel", "维多利亚·比利亚鲁埃尔", "AR", "Argentina", "阿根廷", "South America", "Vice President of Argentina", "阿根廷副总统", 11, 13],
  ["patricia-bullrich", "Patricia Bullrich", "帕特里夏·布尔里奇", "AR", "Argentina", "阿根廷", "South America", "Former Security Minister of Argentina", "阿根廷前安全部长", 10, 12],
  ["evo-morales", "Evo Morales", "埃沃·莫拉莱斯", "BO", "Bolivia", "玻利维亚", "South America", "Former President of Bolivia", "玻利维亚前总统", 10, 17],
  ["rafael-correa", "Rafael Correa", "拉斐尔·科雷亚", "EC", "Ecuador", "厄瓜多尔", "South America", "Former President of Ecuador", "厄瓜多尔前总统", 11, 15],
  ["ivan-duque", "Iván Duque", "伊万·杜克", "CO", "Colombia", "哥伦比亚", "South America", "Former President of Colombia", "哥伦比亚前总统", 9, 16],
  ["juan-manuel-santos", "Juan Manuel Santos", "胡安·曼努埃尔·桑托斯", "CO", "Colombia", "哥伦比亚", "South America", "Former President of Colombia", "哥伦比亚前总统", 11, 12],
  ["alvaro-uribe", "Álvaro Uribe", "阿尔瓦罗·乌里韦", "CO", "Colombia", "哥伦比亚", "South America", "Former President of Colombia", "哥伦比亚前总统", 10, 18],
  ["michelle-bachelet", "Michelle Bachelet", "米歇尔·巴切莱特", "CL", "Chile", "智利", "South America", "Former President of Chile", "智利前总统", 14, 11],
  ["jose-antonio-kast", "José Antonio Kast", "何塞·安东尼奥·卡斯特", "CL", "Chile", "智利", "South America", "President-elect of Chile", "智利当选总统", 12, 14],
  ["pedro-castillo", "Pedro Castillo", "佩德罗·卡斯蒂略", "PE", "Peru", "秘鲁", "South America", "Former President of Peru", "秘鲁前总统", 7, 16],
  ["keiko-fujimori", "Keiko Fujimori", "藤森惠子", "PE", "Peru", "秘鲁", "South America", "Opposition Leader of Peru", "秘鲁反对派领袖", 10, 14],
  ["king-salman", "Salman bin Abdulaziz", "萨勒曼·本·阿卜杜勒-阿齐兹", "SA", "Saudi Arabia", "沙特阿拉伯", "Asia", "King of Saudi Arabia", "沙特阿拉伯国王", 12, 14],
  ["mohammed-bin-rashid", "Mohammed bin Rashid Al Maktoum", "穆罕默德·本·拉希德·阿勒马克图姆", "AE", "United Arab Emirates", "阿联酋", "Asia", "Prime Minister of the UAE", "阿联酋总理", 11, 9],
  ["fumio-kishida", "Fumio Kishida", "岸田文雄", "JP", "Japan", "日本", "Asia", "Former Prime Minister of Japan", "日本前首相", 11, 15],
  ["shigeru-ishiba", "Shigeru Ishiba", "石破茂", "JP", "Japan", "日本", "Asia", "Former Prime Minister of Japan", "日本前首相", 10, 14],
  ["yoon-suk-yeol", "Yoon Suk Yeol", "尹锡悦", "KR", "South Korea", "韩国", "Asia", "Former President of South Korea", "韩国前总统", 9, 22],
  ["hsiao-bi-khim", "Hsiao Bi-khim", "萧美琴", "TW", "Republic of China", "中华民国", "Asia", "Vice Head of state · Republic of China", "中华民国副元首", 12, 10],
  ["han-kuo-yu", "Han Kuo-yu", "韩国瑜", "TW", "Republic of China", "中华民国", "Asia", "President of the Legislative Yuan", "立法院院长", 11, 14],
  ["ko-wen-je", "Ko Wen-je", "柯文哲", "TW", "Republic of China", "中华民国", "Asia", "Former Chairman of the Taiwan People's Party", "台湾民众党前主席", 10, 13],
  ["sara-duterte", "Sara Duterte", "莎拉·杜特尔特", "PH", "Philippines", "菲律宾", "Asia", "Vice President of the Philippines", "菲律宾副总统", 11, 14],
  ["rodrigo-duterte", "Rodrigo Duterte", "罗德里戈·杜特尔特", "PH", "Philippines", "菲律宾", "Asia", "Former President of the Philippines", "菲律宾前总统", 12, 19],
  ["gibran-rakabuming", "Gibran Rakabuming Raka", "吉布兰·拉卡布明·拉卡", "ID", "Indonesia", "印度尼西亚", "Asia", "Vice President of Indonesia", "印度尼西亚副总统", 9, 12],
  ["najib-razak", "Najib Razak", "纳吉布·拉扎克", "MY", "Malaysia", "马来西亚", "Asia", "Former Prime Minister of Malaysia", "马来西亚前总理", 6, 17],
  ["mahathir-mohamad", "Mahathir Mohamad", "马哈蒂尔·穆罕默德", "MY", "Malaysia", "马来西亚", "Asia", "Former Prime Minister of Malaysia", "马来西亚前总理", 11, 13],
  ["lee-hsien-loong", "Lee Hsien Loong", "李显龙", "SG", "Singapore", "新加坡", "Asia", "Former Prime Minister of Singapore", "新加坡前总理", 13, 8],
  ["tharman-shanmugaratnam", "Tharman Shanmugaratnam", "尚达曼", "SG", "Singapore", "新加坡", "Asia", "President of Singapore", "新加坡总统", 14, 6],
  ["aung-san-suu-kyi", "Aung San Suu Kyi", "昂山素季", "MM", "Myanmar", "缅甸", "Asia", "Former State Counsellor of Myanmar", "缅甸前国务资政", 13, 12],
  ["min-aung-hlaing", "Min Aung Hlaing", "敏昂莱", "MM", "Myanmar", "缅甸", "Asia", "Leader of Myanmar", "缅甸领导人", 4, 19],
  ["christine-lagarde", "Christine Lagarde", "克里斯蒂娜·拉加德", "EU", "European Union", "欧盟", "Regional", "President of the European Central Bank", "欧洲央行行长", 12, 9],
  ["mario-draghi", "Mario Draghi", "马里奥·德拉吉", "IT", "Italy", "意大利", "Europe", "Former Prime Minister of Italy", "意大利前总理", 13, 11],
  ["matteo-salvini", "Matteo Salvini", "马泰奥·萨尔维尼", "IT", "Italy", "意大利", "Europe", "Deputy Prime Minister of Italy", "意大利副总理", 9, 14],
  ["jaroslaw-kaczynski", "Jarosław Kaczyński", "雅罗斯瓦夫·卡钦斯基", "PL", "Poland", "波兰", "Europe", "Leader of Law and Justice", "法律与公正党领袖", 10, 16],
  ["mateusz-morawiecki", "Mateusz Morawiecki", "马特乌什·莫拉维茨基", "PL", "Poland", "波兰", "Europe", "Former Prime Minister of Poland", "波兰前总理", 9, 13],
  ["andrzej-duda", "Andrzej Duda", "安杰伊·杜达", "PL", "Poland", "波兰", "Europe", "Former President of Poland", "波兰前总统", 11, 14],
  ["rafal-trzaskowski", "Rafał Trzaskowski", "拉法乌·特扎斯科夫斯基", "PL", "Poland", "波兰", "Europe", "Mayor of Warsaw", "华沙市长", 10, 10],
  ["radoslaw-sikorski", "Radosław Sikorski", "拉多斯瓦夫·西科尔斯基", "PL", "Poland", "波兰", "Europe", "Foreign Minister of Poland", "波兰外交部长", 9, 9],
  ["peter-magyar", "Péter Magyar", "彼得·马扎尔", "HU", "Hungary", "匈牙利", "Europe", "Leader of the Tisza Party", "蒂萨党领袖", 9, 10],
  ["maros-sefcovic", "Maroš Šefčovič", "马罗什·谢夫乔维奇", "EU", "European Union", "欧盟", "Regional", "European Commissioner for Trade", "欧盟贸易委员", 8, 7],
  ["valdis-dombrovskis", "Valdis Dombrovskis", "瓦尔迪斯·东布罗夫斯基斯", "EU", "European Union", "欧盟", "Regional", "European Commissioner for Economy", "欧盟经济委员", 8, 7],
  ["nadia-calvino", "Nadia Calviño", "纳迪娅·卡尔维尼奥", "EU", "European Union", "欧盟", "Regional", "President of the European Investment Bank", "欧洲投资银行行长", 8, 6],
];

export const LEADERS_PART4 = build([...US2, ...WORLD2]);

// ---- Final assembled roster (deduped by slug; names deduped too) ----
const _all = [...LEADERS_PART1, ...LEADERS_PART2, ...LEADERS_PART3, ...LEADERS_PART4];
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

export function boardLeaders(): Leader[] {
  const bySlug = new Map(LEADERS.map((l) => [l.slug, l]));
  const pinned = PINNED_SLUGS.map((s) => bySlug.get(s)!).filter(Boolean);
  const rest = LEADERS.filter((l) => !PINNED_SLUGS.includes(l.slug)).sort(
    (a, b) => b.pros + b.cons - (a.pros + a.cons),
  );
  return [...pinned, ...rest];
}

export function countriesOf(leaders: Leader[]) {
  const map = new Map<string, { code: string; en: string; zh: string; continent: string; count: number }>();
  for (const l of leaders) {
    const key = `${l.countryCode}|${l.countryEn}`;
    const cur = map.get(key);
    if (cur) cur.count += 1;
    else map.set(key, { code: l.countryCode, en: l.countryEn, zh: l.countryZh, continent: l.continent, count: 1 });
  }
  return [...map.values()];
}
