// Opinion Wall — first-layer moderation screen (client side).
// Mirrors the Legal page rules. This is layer 1 only: the server RPCs
// enforce uniqueness / length / ad-token, and reports go to the owner
// for the final call. AI review is the second layer
// (supabase/functions/moderate).
//
// Model (Li, 2026-12-06 — collapse, not block): only a DIRECT, SPECIFIC
// threat of violence (a "true threat") is blocked and never published.
// Everything else problematic is published, automatically COLLAPSED and
// LABELED (like X sensitive content); the reader opens it with one
// extra click. Attaching a source avoids the collapse for serious
// allegations (the source is the way out, not a publish requirement).
//   block — direct violent threat (true threat, unprotected speech).
//   collapse "unsubstantiated" — serious allegation (B-level) stated as
//       fact WITHOUT a source link.
//   collapse "vulgar" — profanity / crude vulgar language.
//   collapse "personal_attack" — hate slur or personal attack
//       (non-violent).
//   collapse "graphic" — gore / graphic violent content.
//   ok — nothing matched, including a B-level allegation WITH a source
//       and subjective remarks ("a joke", "a clown").

export type CollapseLabel = "unsubstantiated" | "vulgar" | "personal_attack" | "graphic";
export type CollapseLevel = "block" | "collapse" | "ok";

export type CollapseResult = {
  level: CollapseLevel;
  collapseLabel?: CollapseLabel;
  matched?: string;
  message?: string;
};

// BLOCK: direct, specific threats of violence (true threats). Kept
// deliberately short — the wordlist is a tripwire, not a verdict;
// reports + owner review are the backstop. A threat must name a
// violent act against a person; violent words without a person target
// (e.g. "gore", "bloodbath") are graphic content, not a threat.
// Coverage: verb + pronoun ("kill him"), verb + "the <role>"
// ("murder the president"), imperative + name ("Kill Trump"), passive
// voice ("he should be shot"), modal + verb ("someone should kill
// him"), and "I will kill". The imperative + name branch is
// case-sensitive on the name on purpose, so "shoot the video" does
// not match. The Chinese branch needs a person target after 杀了, so
// "他杀了人" (he killed someone — an allegation) falls through to the
// B-level collapse instead of being blocked.
const THREAT_PATTERNS: RegExp[] = [
  /\b(kill|murder|assassinate|shoot|stab|bomb|hang|lynch)\s+(him|her|them|you|this|that)\b/i,
  /\b(kill|murder|assassinate|shoot|stab|bomb|hang|lynch)\s+the\s+(president|prime\s+minister|minister|leader|king|queen|dictator|senator|governor|mayor|chief|general|officer|man|woman|guy|person|people|child|children|baby|family)\b/i,
  /(?:^|[.!?]\s+)(?:please\s+)?(?:[Kk]ill|[Mm]urder|[Aa]ssassinate|[Ss]hoot|[Ss]tab|[Bb]omb|[Hh]ang|[Ll]ynch)\s+[A-Z][a-z]+\b/,
  /\b(should|must|ought to|deserves to|needs to)\s+be\s+(killed|murdered|assassinated|shot|stabbed|bombed|hanged|lynched|executed|beheaded|decapitated)\b/i,
  /\b(should|must|ought to|needs to)\s+(kill|murder|assassinate|shoot|stab|bomb|hang|lynch)\b/i,
  /\b(death threat|i will kill|i'll kill|should die|must die|deserves to die)\b/i,
  /去死|杀了(他|她|你|你们|他们|她们|它)|暗杀|枪杀|弄死/,
];

// B-level: serious accusations that need evidence, not a keyword ban.
// Without a source they collapse as "unsubstantiated"; with a source
// they publish normally (with the source label).
const B_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\b(corrupt|corruption|bribe|bribery|embezzle|embezzlement|kickback)\b/i, label: "corruption / bribery" },
  { re: /\b(raped?|rapist|sexual assault|molest)\b/i, label: "sexual assault" },
  { re: /\b(murderer|murdered|killed someone|homicide)\b/i, label: "murder" },
  { re: /\b(treason|traitor|treasonous)\b/i, label: "treason" },
  { re: /\b(liar|lying|lied about|fabricated|fake news merchant)\b/i, label: "lying" },
  { re: /\b(bitch|slut|whore|promiscuous|sleeping around|sex addict)\b/i, label: "sexual-life claim" },
  { re: /贪污|受贿|腐败|强奸|谋杀|杀了?人|叛国|撒谎|骗子|荡妇|婊子|性生活/, label: "serious accusation" },
];

// Vulgar / profane language (collapses as "vulgar"). Deliberately
// short — the wordlist is a tripwire, not a verdict.
// NOTE (migration 0013): "whore" and "slut" are NOT here — they are
// B-level sexual-life claims (see B_PATTERNS): without a source they
// collapse as "unsubstantiated", with a source they publish normally
// and the AI is the backstop. Listing them here too would map a
// sexual-life claim to "vulgar" whenever a source was attached.
const VULGAR_PATTERNS: RegExp[] = [
  /\b(fuck|fucking|shit|shitty|damn|bastard|asshole|motherfucker|bullshit|crap|cunt|dickhead)\b/i,
  /操|他妈|狗屁|放屁|去你妈|草泥马/,
];

// Hate slurs and direct personal attacks (collapses as
// "personal_attack"). Non-violent only — a violent act against a
// person is a threat (block), not an attack (collapse). Covers
// second person ("you're an idiot") and third person ("he is a
// moron", "she's stupid").
const PERSONAL_ATTACK_PATTERNS: RegExp[] = [
  /\b(nigger|nigga|niggah|faggot|chink|kike|spic|gook|wetback)\b/i,
  /\b(?:you'?re?|you are|he'?s|he is|she'?s|she is|they'?re?|they are)\s+(?:an?\s+)?(?:idiots?|morons?|stupid|dumb|fools?|imbeciles?|retards?)\b/i,
  /\b(shut up|fuck (you|him|her|them))\b/i,
  /傻逼|白痴|脑残|废物|混蛋|王八蛋|畜生|贱人|狗东西|蠢货|智障|人渣/,
];

// Gore / graphic violent content (collapses as "graphic"). Violent
// words WITHOUT a person target — with a target it is a threat (block).
const GRAPHIC_PATTERNS: RegExp[] = [
  /\b(behead|beheaded|dismember|dismembered|mutilat|gore|gory|bloodbath|torture|tortured|decapitat)\b/i,
  /血腥|断头|分尸|肢解|虐杀|血肉模糊|碎尸/,
];

// Gentle subjective remarks — always pass, no evidence needed.
const JOKE_PATTERNS: RegExp[] = [
  /\b(a joke|such a joke|a clown|total clown|laughing stock|ridiculous)\b/i,
  /笑料|小丑|笑话|滑稽/,
];

export function collapseFor(text: string, hasSource: boolean): CollapseResult {
  const t = (text || "").trim();
  if (!t) return { level: "ok" };
  for (const re of THREAT_PATTERNS) {
    if (re.test(t)) {
      return {
        level: "block",
        matched: "direct threat of violence",
        message:
          "This is a direct threat of violence, which cannot be published. Please rewrite it as factual criticism.",
      };
    }
  }
  if (!hasSource) {
    for (const { re, label } of B_PATTERNS) {
      if (re.test(t)) {
        return {
          level: "collapse",
          collapseLabel: "unsubstantiated",
          matched: label,
          message:
            `This makes a serious allegation (${label}) without a source, so it will be published collapsed and labeled as an unsubstantiated allegation. Attach a media report or official document link to publish it normally.`,
        };
      }
    }
  }
  for (const re of VULGAR_PATTERNS) {
    if (re.test(t)) {
      return {
        level: "collapse",
        collapseLabel: "vulgar",
        matched: "vulgar language",
        message: "This contains vulgar language, so it will be published collapsed and labeled.",
      };
    }
  }
  for (const re of PERSONAL_ATTACK_PATTERNS) {
    if (re.test(t)) {
      return {
        level: "collapse",
        collapseLabel: "personal_attack",
        matched: "personal attack",
        message: "This contains a personal attack, so it will be published collapsed and labeled.",
      };
    }
  }
  for (const re of GRAPHIC_PATTERNS) {
    if (re.test(t)) {
      return {
        level: "collapse",
        collapseLabel: "graphic",
        matched: "graphic content",
        message: "This contains graphic content, so it will be published collapsed and labeled.",
      };
    }
  }
  for (const re of JOKE_PATTERNS) {
    if (re.test(t)) return { level: "ok" };
  }
  return { level: "ok" };
}

// Back-compat wrapper: the old screenText levels, for callers that only
// need to know whether a text is a direct threat (block) or a serious
// allegation without a source (needs a source). Prefer collapseFor.
export type ScreenLevel = "ok" | "A" | "B" | "joke";
export type ScreenResult = { level: ScreenLevel; matched?: string; message?: string };
export function screenText(text: string): ScreenResult {
  const r = collapseFor(text, false);
  if (r.level === "block") return { level: "A", matched: r.matched, message: r.message };
  if (r.collapseLabel === "unsubstantiated") return { level: "B", matched: r.matched, message: r.message };
  return { level: "ok" };
}

// Disposable-email domains blocked at registration. Maintained list of
// common throwaway providers; add more domains here, never weaken it.
export const DISPOSABLE_DOMAINS: string[] = [
  "mailinator.com", "mailinator.net", "tempmail.com", "temp-mail.org",
  "guerrillamail.com", "guerrillamail.net", "10minutemail.com",
  "10minutemail.net", "yopmail.com", "yopmail.fr", "yopmail.net",
  "trashmail.com", "trashmail.net", "getnada.com", "maildrop.cc",
  "sharklasers.com", "grr.la", "guerrillamailblock.com", "pokemail.net",
  "spamgourmet.com", "mailexpire.com", "tempinbox.com", "dispostable.com",
  "throwawaymail.com", "fakeinbox.com", "mintemail.com", "mytemp.email",
  "temp-mail.io", "mailnesia.com", "emailondeck.com", "mohmal.com",
  "meetincome.com",
];

export function isDisposableEmail(email: string): boolean {
  const domain = (email.split("@")[1] || "").trim().toLowerCase();
  return DISPOSABLE_DOMAINS.includes(domain);
}
