// Opinion Wall — display names for anonymous posters (Li, 2026-12-11).
// "不要再出现匿名作为署名了": no post ever shows "Anonymous" as its
// author. A name typed in the composer is stored server-side
// (reasons.display_name, migration 0025); when the field is left blank
// the client auto-generates a fitting name from the pools below and
// remembers it on the device. fallbackDisplayName derives a stable
// name from the post id for any legacy row whose display_name is still
// null, so the word "Anonymous" can never render as an author.

type Pool = { first: string[]; last: string[]; familyFirst?: boolean; joiner?: string };

const POOLS: Record<string, Pool> = {
  en: { first: ["James","Mary","John","Patricia","Robert","Jennifer","Michael","Linda","William","Elizabeth","David","Barbara","Richard","Susan","Joseph","Jessica","Thomas","Sarah","Charles","Karen","Daniel","Nancy","Matthew","Lisa"], last: ["Smith","Johnson","Williams","Brown","Jones","Garcia","Miller","Davis","Wilson","Anderson","Taylor","Moore","Jackson","Martin","Lee","Thompson","White","Harris","Clark","Lewis","Robinson","Walker","Hall","Allen"] },
  "zh-CN": { first: ["伟","芳","娜","敏","静","磊","洋","艳","勇","杰","涛","明","超","雪","霞","平"], last: ["王","李","张","刘","陈","杨","黄","赵","周","吴","徐","孙","胡","朱","高","林"], familyFirst: true, joiner: "" },
  "zh-TW": { first: ["志明","淑芬","建宏","美玲","俊傑","雅婷","宗翰","怡君","家豪","欣怡","冠宇","佳穎"], last: ["陳","林","黃","張","李","王","吳","劉","蔡","楊","許","鄭"], familyFirst: true, joiner: "" },
  es: { first: ["José","María","Antonio","Carmen","Manuel","Ana","Francisco","Isabel","Javier","Lucía","Carlos","Elena"], last: ["García","Rodríguez","González","Fernández","López","Martínez","Sánchez","Pérez","Gómez","Martín","Jiménez","Ruiz"] },
  fr: { first: ["Jean","Marie","Pierre","Françoise","Michel","Monique","Alain","Isabelle","Philippe","Catherine","Nicolas","Nathalie"], last: ["Martin","Bernard","Dubois","Thomas","Robert","Richard","Petit","Durand","Leroy","Moreau","Simon","Laurent"] },
  ar: { first: ["محمد","فاطمة","أحمد","مريم","علي","خديجة","عمر","عائشة","يوسف","نور","خالد","سارة"], last: ["النجار","الحداد","الخطيب","العربي","الحسيني","القاضي","الشريف","المنصور","الحكيم","السيد","العطار","الفرح"] },
  ru: { first: ["Александр","Елена","Дмитрий","Наталья","Сергей","Ольга","Андрей","Татьяна","Михаил","Анна","Владимир","Мария"], last: ["Иванов","Смирнов","Кузнецов","Попов","Васильев","Петров","Соколов","Михайлов","Новиков","Фёдоров","Морозов","Волков"] },
  uk: { first: ["Олександр","Олена","Дмитро","Наталія","Андрій","Тетяна","Сергій","Ірина","Микола","Ганна","Василь","Марія"], last: ["Шевченко","Коваленко","Бондаренко","Ткаченко","Кравченко","Олійник","Шевчук","Поліщук","Бойко","Лисенко","Мельник","Ковальчук"] },
  fa: { first: ["محمد","فاطمه","علی","زهرا","رضا","مریم","حسین","خدیجه","مهدی","سارا","امیر","نگار"], last: ["محمدی","حسینی","رضایی","کریمی","موسوی","احمدی","صادقی","رحیمی","هاشمی","قاسمی","نجفی","مرادی"] },
  pt: { first: ["João","Maria","António","Ana","Manuel","Isabel","José","Teresa","Carlos","Inês","Pedro","Mariana"], last: ["Silva","Santos","Ferreira","Pereira","Oliveira","Costa","Rodrigues","Martins","Jesus","Sousa","Fernandes","Gonçalves"] },
  it: { first: ["Giuseppe","Maria","Antonio","Anna","Giovanni","Rosa","Mario","Angela","Luigi","Giulia","Francesco","Sara"], last: ["Rossi","Russo","Ferrari","Greco","Marino","Moretti","Conti","Bruno","Rizzo","Gallo","Mancini","Villa"] },
  de: { first: ["Thomas","Sabine","Michael","Petra","Andreas","Monika","Stefan","Birgit","Christian","Claudia","Markus","Susanne"], last: ["Müller","Schmidt","Schneider","Fischer","Weber","Meyer","Wagner","Becker","Hoffmann","Schulz","Koch","Richter"] },
  he: { first: ["דוד","מרים","יוסי","רחל","אברהם","שרה","משה","לאה","יעקב","חנה","אלי","תמר"], last: ["כהן","לוי","פרץ","ביטון","דוד","אברהם","פרידמן","שפירא","אזולאי","אוחיון","חדד","גבאי"] },
  ja: { first: ["健一","美咲","大輔","由美","翔太","あかり","拓也","さくら","浩二","真理","哲也","恵","直樹","千夏","和也","彩乃"], last: ["田中","佐藤","鈴木","高橋","渡辺","山本","中村","小林","加藤","吉田","山田","佐々木","山口","松本","井上","木村"], familyFirst: true, joiner: "" },
  ko: { first: ["민준","서연","지훈","하은","도윤","지아","준서","서현","예준","지민","시우","하린"], last: ["김","이","박","최","정","강","조","윤","장","임","한","오"], familyFirst: true, joiner: "" },
  hi: { first: ["आरव","प्रिया","रोहन","अंजलि","विक्रम","स्नेहा","अर्जुन","कविता","राजेश","पूजा","संजय","नेहा"], last: ["शर्मा","वर्मा","गुप्ता","मेहता","सिंह","कुमार","पटेल","राव","नायर","जोशी","मिश्रा","यादव"] },
  ta: { first: ["அருண்","பிரியா","கார்த்திக்","திவ்யா","ராஜேஷ்","கவிதா","விஜய்","அனிதா","சுரேஷ்","மீனா","அஜித்","ஸ்ரீ"], last: ["குமார்","ராஜன்","முருகன்","செல்வம்","நாயர்","பிள்ளை","ஐயர்","சுப்பிரமணியம்","வேலு","கண்ணன்","ராமன்","சந்திரன்"] },
  vi: { first: ["Minh","Linh","Tuấn","Hương","Hùng","Mai","Dũng","Thu","Nam","Trang","Khoa","Phương"], last: ["Nguyễn","Trần","Lê","Phạm","Hoàng","Vũ","Đặng","Bùi","Đỗ","Hồ","Ngô","Dương"], familyFirst: true },
  th: { first: ["สมชาย","สมหญิง","วิชัย","สุดา","ประเสริฐ","มาลี","อนุชา","พรทิพย์","ธนกร","กัญญา","ภาคภูมิ","รัตนา"], last: ["ใจดี","สุขสันต์","มั่นคง","ทองดี","แสงทอง","บุญมี","ศรีสุข","วงศ์ใหญ่","พรหมมา","ชัยชนะ","รัตนกุล","สมบูรณ์"] },
  id: { first: ["Budi","Siti","Agus","Dewi","Joko","Rina","Bambang","Sri","Andi","Fitri","Dedi","Lestari"], last: ["Santoso","Wijaya","Saputra","Nugroho","Pratama","Sari","Rahmawati","Kusuma","Hidayat","Nugraha","Putri","Ramadhan"] },
  tr: { first: ["Mehmet","Fatma","Mustafa","Ayşe","Ahmet","Emine","Ali","Hatice","Hüseyin","Zeynep","İbrahim","Elif"], last: ["Yılmaz","Kaya","Demir","Şahin","Çelik","Yıldız","Yıldırım","Öztürk","Aydın","Özdemir","Arslan","Doğan"] },
  fil: { first: ["Jose","Maria","Juan","Ana","Pedro","Rosa","Antonio","Luz","Manuel","Elena","Ramon","Corazon"], last: ["Santos","Reyes","Cruz","Bautista","Ocampo","Garcia","Mendoza","Torres","Tomas","Andrada","Castillo","Flores"] },
  pl: { first: ["Jan","Anna","Piotr","Maria","Krzysztof","Katarzyna","Andrzej","Małgorzata","Tomasz","Agnieszka","Paweł","Ewa"], last: ["Nowak","Kowalski","Wiśniewski","Wójcik","Kowalczyk","Lewandowski","Zielińska","Szymański","Woźniak","Dąbrowski","Kozłowska","Jankowski"] },
  nl: { first: ["Jan","Anna","Pieter","Maria","Willem","Johanna","Hendrik","Cornelia","Gerrit","Elisabeth","Dirk","Adriana"], last: ["de Jong","Jansen","de Vries","van den Berg","van Dijk","Bakker","Janssen","Visser","Smit","Meijer","de Boer","Mulder"] },
  el: { first: ["Γιώργος","Μαρία","Δημήτρης","Ελένη","Κώστας","Κατερίνα","Νίκος","Βασιλική","Γιάννης","Χριστίνα","Παναγιώτης","Αθανασία"], last: ["Παπαδόπουλος","Παπαδάκης","Βασιλείου","Γεωργίου","Νικολάου","Δημητρίου","Ιωάννου","Χριστοδούλου","Παππάς","Μακρής","Βλάχος","Οικονόμου"] },
  ro: { first: ["Ion","Maria","Gheorghe","Elena","Vasile","Ana","Nicolae","Ioana","Dumitru","Mihaela","Constantin","Andreea"], last: ["Popescu","Ionescu","Popa","Radu","Dumitrescu","Stan","Stoica","Gheorghiu","Matei","Ciobanu","Vasile","Tudor"] },
  cs: { first: ["Jan","Marie","Petr","Jana","Josef","Eva","Pavel","Hana","Tomáš","Lenka","Martin","Kateřina"], last: ["Novák","Svoboda","Novotný","Dvořák","Černý","Procházka","Kučera","Veselý","Horák","Němec","Marek","Pokorný"] },
  hu: { first: ["László","Mária","István","Katalin","János","Erzsébet","Zoltán","Ilona","Gábor","Éva","Attila","Andrea"], last: ["Nagy","Kovács","Tóth","Szabó","Horváth","Varga","Kiss","Molnár","Németh","Farkas","Balogh","Papp"] },
  sv: { first: ["Lars","Anna","Anders","Maria","Johan","Karin","Per","Eva","Nils","Kristina","Erik","Lena"], last: ["Andersson","Johansson","Karlsson","Nilsson","Eriksson","Larsson","Olsson","Persson","Svensson","Gustafsson","Pettersson","Jonsson"] },
  no: { first: ["Jan","Anne","Per","Kari","Bjørn","Ingrid","Ole","Liv","Lars","Marit","Knut","Hilde"], last: ["Hansen","Johansen","Olsen","Larsen","Andersen","Pedersen","Nilsen","Kristiansen","Jensen","Karlsen","Johnsen","Pettersen"] },
  da: { first: ["Lars","Mette","Jens","Hanne","Peter","Kirsten","Niels","Anne","Henrik","Susanne","Thomas","Lone"], last: ["Nielsen","Jensen","Hansen","Pedersen","Andersen","Christensen","Larsen","Sørensen","Rasmussen","Jørgensen","Petersen","Madsen"] },
  fi: { first: ["Juhani","Maria","Matti","Anna","Pekka","Liisa","Antti","Sari","Jari","Tiina","Mikko","Päivi"], last: ["Korhonen","Virtanen","Mäkinen","Nieminen","Mäkelä","Hämäläinen","Laine","Järvinen","Lehtonen","Lehtinen","Saarinen","Laitinen"] },
  bn: { first: ["রাহুল","প্রিয়া","অমিত","সুমনা","সঞ্জয়","রীনা","বিকাশ","অনিতা","প্রদীপ","কবিতা","সুজিত","মৌসুমী"], last: ["দাস","সরকার","ঘোষ","বসু","চক্রবর্তী","মুখার্জি","ব্যানার্জি","চ্যাটার্জি","রায়","সেন","পাল","মণ্ডল"] },
  ur: { first: ["محمد","فاطمہ","علی","عائشہ","احمد","زینب","حسن","مریم","عمر","خدیجہ","بلال","حرا"], last: ["خان","احمد","علی","حسین","شاہ","ملک","قریشی","چوہدری","بٹ","شیخ","انصاری","صدیقی"] },
  ms: { first: ["Ahmad","Siti","Mohd","Nur","Abdul","Aisyah","Muhammad","Fatimah","Ismail","Khadijah","Hassan","Mariam"], last: ["Abdullah","Ahmad","Mohamed","Ismail","Hassan","Ibrahim","Osman","Yusof","Ali","Rahman","Salleh","Hashim"] },
  mn: { first: ["Бат","Сарнай","Дорж","Оюун","Ганболд","Номин","Төмөр","Ариунаа","Энхбат","Мөнхзул","Баяр","Хулан"], last: ["Батбаяр","Дорж","Ганболд","Энхбат","Баатар","Мөнхбат","Очир","Сүхбат","Алтан","Цэрэн","Жаргал","Эрдэнэ"], familyFirst: true },
};

function poolFor(lang: string): Pool {
  return POOLS[lang] || POOLS.en;
}

function combine(pool: Pool, firstIdx: number, lastIdx: number): string {
  const first = pool.first[firstIdx % pool.first.length];
  const last = pool.last[lastIdx % pool.last.length];
  const joiner = pool.joiner ?? " ";
  return pool.familyFirst ? `${last}${joiner}${first}` : `${first}${joiner}${last}`;
}

/** A fresh random fitting name for a new anonymous post. */
export function randomDisplayName(lang: string): string {
  const pool = poolFor(lang);
  const fi = Math.floor(Math.random() * pool.first.length);
  const li = Math.floor(Math.random() * pool.last.length);
  return combine(pool, fi, li);
}

/** Stable generated name for a legacy row with no stored display_name.
 * Deterministic from the post id, so the same post always shows the
 * same name — and never the word "Anonymous". */
export function fallbackDisplayName(id: string, lang: string): string {
  const pool = poolFor(lang);
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return combine(pool, h, Math.floor(h / pool.first.length));
}

/** Rough script detection for rows with no stored language (rebuttals),
 * so a generated author name fits the language of the text — a Chinese
 * post gets a Chinese name (Li, 2026-12-11). Latin text defaults to
 * English names. */
export function nameLangForText(text: string): string {
  if (/[\u3040-\u30ff]/.test(text)) return "ja";
  if (/[\uac00-\ud7a3]/.test(text)) return "ko";
  if (/[\u4e00-\u9fff]/.test(text)) {
    // Traditional-only characters → Traditional Chinese name pool.
    return /[這裡們為麼國時會說來過還進遠運達選邊個點開關門問間陽陰階際陸]/.test(text) ? "zh-TW" : "zh-CN";
  }
  if (/[\u0400-\u04ff]/.test(text)) return "ru";
  if (/[\u0600-\u06ff]/.test(text)) return "ar";
  if (/[\u0590-\u05ff]/.test(text)) return "he";
  if (/[\u0900-\u097f]/.test(text)) return "hi";
  if (/[\u0b80-\u0bff]/.test(text)) return "ta";
  if (/[\u0e00-\u0e7f]/.test(text)) return "th";
  if (/[\u0980-\u09ff]/.test(text)) return "bn";
  if (/[\u0370-\u03ff]/.test(text)) return "el";
  return "en";
}

/** Does this author name's script fit the post text's script? A Chinese
 * post signed "Sandra Thomas" looks fake (Li, 2026-12-11) — when the
 * stored name's script family differs from the text's, the display
 * layer substitutes a generated fitting name. Kanji/kana/hangul count
 * as one family so Japanese names on Japanese posts always fit. */
export function nameFitsText(name: string, text: string): boolean {
  const fam = (t: string): string => {
    if (/[\u3040-\u30ff\uac00-\ud7a3\u4e00-\u9fff]/.test(t)) return "cjk";
    if (/[\u0400-\u04ff]/.test(t)) return "cyrillic";
    if (/[\u0600-\u06ff]/.test(t)) return "arabic";
    if (/[\u0590-\u05ff]/.test(t)) return "hebrew";
    if (/[\u0900-\u097f]/.test(t)) return "devanagari";
    if (/[\u0b80-\u0bff]/.test(t)) return "tamil";
    if (/[\u0e00-\u0e7f]/.test(t)) return "thai";
    if (/[\u0980-\u09ff]/.test(t)) return "bengali";
    if (/[\u0370-\u03ff]/.test(t)) return "greek";
    return "latin";
  };
  return fam(name) === fam(text);
}
