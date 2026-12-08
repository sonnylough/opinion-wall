// Opinion Wall — device identity + language persistence.
// This is the ONLY localStorage use on the site, and both keys are
// documented here on purpose:
//   ow_device : { id: "<random UUID>", helpSeen: true|false,
//               displayName?: "<anonymous display name>" }
//               Random per-browser id used for anonymous posting limits,
//               ad-watch sessions, reports and the 2-registrations-per-day
//               rule. It is NOT an account and NOT a login.
//               displayName is the optional name an anonymous poster types
//               in the composer; it is shown on that device's own posts
//               only (other devices still see "Anonymous #tail") because
//               the reasons table has no display-name column to store it
//               in — a future migration can make it public.
//   ow_lang   : the UI language code (e.g. "en", "zh-CN").
//   ow_mismatch_streak : consecutive stance-mismatch refusals on this
//               device (Trojan Horse rule, Li 2026-12-06): 2 in a row =
//               1 'mismatch' violation is recorded (see lib/store.tsx);
//               reset to 0 on any successful post. Plain number string.
// No accounts, posts, votes or tokens are ever stored locally.

export type DeviceRecord = { id: string; helpSeen?: boolean; displayName?: string };

const DEVICE_KEY = "ow_device";
const LANG_KEY = "ow_lang";
const MISMATCH_STREAK_KEY = "ow_mismatch_streak";

function randomId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch { /* fall through */ }
  return "d-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

// In-memory cache (Li, 2026-12-07 — ad unlock flakiness): when
// localStorage writes fail (private mode), every getDeviceRecord()
// call minted a NEW random id, so the ad-watch start and the token
// fetch used different device hashes and the server never issued a
// token. Caching the id for the page lifetime makes start/finish
// agree even when persistence is unavailable. (Across reloads in
// private mode the id still changes — that is expected; the id only
// has to be stable within one page load.)
let cachedRec: DeviceRecord | null = null;

export function getDeviceRecord(): DeviceRecord {
  if (cachedRec) return cachedRec;
  if (typeof window === "undefined") return { id: "server" };
  try {
    const raw = localStorage.getItem(DEVICE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DeviceRecord;
      if (parsed && typeof parsed.id === "string" && parsed.id) {
        cachedRec = parsed;
        return parsed;
      }
    }
  } catch { /* corrupted entry — recreate below */ }
  const rec: DeviceRecord = { id: randomId() };
  try { localStorage.setItem(DEVICE_KEY, JSON.stringify(rec)); } catch { /* private mode */ }
  cachedRec = rec;
  return rec;
}

export function getDeviceHash(): string {
  return getDeviceRecord().id;
}

/** Short tail shown after "Anonymous", e.g. "Anonymous #a1b2". */
export function deviceTail(): string {
  return getDeviceHash().replace(/[^a-zA-Z0-9]/g, "").slice(-4) || "0000";
}

export function markHelpSeen(): void {
  try {
    const rec = getDeviceRecord();
    localStorage.setItem(DEVICE_KEY, JSON.stringify({ ...rec, helpSeen: true }));
  } catch { /* noop */ }
}

export function hasSeenHelp(): boolean {
  try { return getDeviceRecord().helpSeen === true; } catch { return false; }
}

/** Optional display name an anonymous poster typed in the composer. */
export function getDisplayName(): string {
  try { return getDeviceRecord().displayName || ""; } catch { return ""; }
}

export function setDisplayName(name: string): void {
  try {
    const rec = getDeviceRecord();
    localStorage.setItem(DEVICE_KEY, JSON.stringify({ ...rec, displayName: name.trim() || undefined }));
  } catch { /* noop */ }
}

export function loadLang(defaultLang = "en"): string {
  try { return localStorage.getItem(LANG_KEY) || defaultLang; } catch { return defaultLang; }
}

export function saveLang(lang: string): void {
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* noop */ }
}

/** Consecutive stance-mismatch refusals on this device (Trojan Horse). */
export function getMismatchStreak(): number {
  try {
    const n = parseInt(localStorage.getItem(MISMATCH_STREAK_KEY) || "0", 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch { return 0; }
}

export function setMismatchStreak(n: number): void {
  try { localStorage.setItem(MISMATCH_STREAK_KEY, String(Math.max(0, Math.floor(n)))); } catch { /* noop */ }
}

/** Increment the streak; returns the new value. */
export function bumpMismatchStreak(): number {
  const n = getMismatchStreak() + 1;
  setMismatchStreak(n);
  return n;
}

/** Reset the streak — called on any successful post. */
export function resetMismatchStreak(): void {
  setMismatchStreak(0);
}
