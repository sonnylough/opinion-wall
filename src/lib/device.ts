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

export function getDeviceRecord(): DeviceRecord {
  if (typeof window === "undefined") return { id: "server" };
  try {
    const raw = localStorage.getItem(DEVICE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DeviceRecord;
      if (parsed && typeof parsed.id === "string" && parsed.id) return parsed;
    }
  } catch { /* corrupted entry — recreate below */ }
  const rec: DeviceRecord = { id: randomId() };
  try { localStorage.setItem(DEVICE_KEY, JSON.stringify(rec)); } catch { /* private mode */ }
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
