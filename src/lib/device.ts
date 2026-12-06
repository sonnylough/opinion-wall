// Opinion Wall — device identity + language persistence.
// This is the ONLY localStorage use on the site, and both keys are
// documented here on purpose:
//   ow_device : { id: "<random UUID>", helpSeen: true|false }
//               Random per-browser id used for anonymous posting limits,
//               ad-watch sessions, reports and the 2-registrations-per-day
//               rule. It is NOT an account and NOT a login.
//   ow_lang   : the UI language code (e.g. "en", "zh-CN").
// No accounts, posts, votes or tokens are ever stored locally.

export type DeviceRecord = { id: string; helpSeen?: boolean };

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

export function loadLang(defaultLang = "en"): string {
  try { return localStorage.getItem(LANG_KEY) || defaultLang; } catch { return defaultLang; }
}

export function saveLang(lang: string): void {
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* noop */ }
}
