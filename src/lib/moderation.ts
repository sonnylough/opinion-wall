// Opinion Wall — first-layer moderation screen (client side).
// Mirrors the Legal page rules. This is layer 1 only: the server RPCs
// enforce uniqueness / length / ad-token, and reports go to the owner
// for the final call. AI review is NOT connected: there is no AI key in
// this build, so no call is pretended. The hook point for it is
// supabase/functions/moderate (not deployed; see README).
//
// Levels:
//   A — threats / hate / personal attacks: blocked outright.
//   B — serious accusations (corruption, bribery, rape, murder, treason,
//       lying, sexual-life claims): evidence flow — with a cited source
//       the post passes with a label; without one the author is gently
//       asked to add a source, may resubmit, and NO violation is recorded.
//   joke — gentle subjective remarks ("a joke", "a clown", "笑料", "小丑"):
//       pass directly, no evidence needed.
//   ok — nothing matched.

export type ScreenLevel = "ok" | "A" | "B" | "joke";

export type ScreenResult = {
  level: ScreenLevel;
  matched?: string;
  message?: string;
};

// A-level: threats, hate slurs, direct personal attacks. Kept deliberately
// short — the wordlist is a tripwire, not a verdict; reports + owner
// review are the backstop.
const A_PATTERNS: RegExp[] = [
  /\b(kill|murder|assassinate|shoot|stab|bomb|hang|lynch)\s+(him|her|them|you|this|that)\b/i,
  /\b(death threat|i will kill|i'll kill|should die|must die|deserves to die)\b/i,
  /\b(fuck(ing)?\s+(you|him|her|them)|shut up,?\s+(idiot|moron|stupid))\b/i,
  /去死|杀了|暗杀|枪杀|弄死/,
];

// B-level: serious accusations that need evidence, not a keyword ban.
const B_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\b(corrupt|corruption|bribe|bribery|embezzle|embezzlement|kickback)\b/i, label: "corruption / bribery" },
  { re: /\b(raped?|rapist|sexual assault|molest)\b/i, label: "sexual assault" },
  { re: /\b(murderer|murdered|killed someone|homicide)\b/i, label: "murder" },
  { re: /\b(treason|traitor|treasonous)\b/i, label: "treason" },
  { re: /\b(liar|lying|lied about|fabricated|fake news merchant)\b/i, label: "lying" },
  { re: /\b(bitch|slut|whore|promiscuous|sleeping around|sex addict)\b/i, label: "sexual-life claim" },
  { re: /贪污|受贿|腐败|强奸|谋杀|杀人|叛国|撒谎|骗子|荡妇|婊子|性生活/, label: "serious accusation" },
];

// Gentle subjective remarks — always pass, no evidence needed.
const JOKE_PATTERNS: RegExp[] = [
  /\b(a joke|such a joke|a clown|total clown|laughing stock|ridiculous)\b/i,
  /笑料|小丑|笑话|滑稽/,
];

export function screenText(text: string): ScreenResult {
  const t = (text || "").trim();
  if (!t) return { level: "ok" };
  for (const re of A_PATTERNS) {
    if (re.test(t)) {
      return {
        level: "A",
        matched: "threat / hate / personal attack",
        message:
          "This looks like a threat, hate speech or personal attack, which is always blocked. Please rewrite it as factual criticism with a source.",
      };
    }
  }
  for (const { re, label } of B_PATTERNS) {
    if (re.test(t)) {
      return {
        level: "B",
        matched: label,
        message:
          `This makes a serious accusation (${label}). With a cited official source it can be published with a label; without one, please add a source link and resubmit. No violation is recorded for this.`,
      };
    }
  }
  for (const re of JOKE_PATTERNS) {
    if (re.test(t)) return { level: "joke" };
  }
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
];

export function isDisposableEmail(email: string): boolean {
  const domain = (email.split("@")[1] || "").trim().toLowerCase();
  return DISPOSABLE_DOMAINS.includes(domain);
}
