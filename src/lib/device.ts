// Opinion Wall — device identity + language persistence.
// This is the ONLY localStorage use on the site, and both keys are
// documented here on purpose:
//   ow_device : { id: "<random UUID>", helpSeen: true|false,
//               displayName?: "<anonymous display name>" }
//               Random per-browser id used for anonymous posting limits,
//               ad-watch sessions, reports and the 2-registrations-per-day
//               rule. It is NOT an account and NOT a login.
//               displayName is the author name an anonymous poster uses
//               (typed in the composer or auto-generated, Li 2026-12-11).
//               It is stored server-side on each post
//               (reasons.display_name, migration 0025) and shown to
//               everyone; the copy here just remembers this device's
//               name so its posts keep one identity. "Anonymous" never
//               appears as an author.
//   ow_lang   : the UI language code (e.g. "en", "zh-CN").
// No accounts, posts, votes or tokens are ever stored locally.

export type DeviceRecord = { id: string; helpSeen?: boolean; displayName?: string };

const DEVICE_KEY = "ow_device";
const LANG_KEY = "ow_lang";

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

/**
 * Synchronously drop this origin's Supabase session token keys
 * (sb-*-auth-token), which the Supabase client itself stores.
 * Used on logout so a getSession() racing the async signOut cannot
 * restore the user and force a second logout click. This does not
 * touch ow_device / ow_lang above.
 */
export function clearSupabaseSession(): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith("sb-") && k.endsWith("-auth-token")) localStorage.removeItem(k);
    }
  } catch { /* noop */ }
}
