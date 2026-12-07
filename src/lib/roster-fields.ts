// Opinion Wall — roster field list for leaders-table SELECTs.
// Used by the DB-driven roster (store.loadDbLeaders) and the leader
// page fallback (DbLeaderFallback). Kept in one place so a new
// roster column only has to be added once.

export const LEADER_ROSTER_FIELDS =
  "slug, name_en, name_zh, country_code, country_en, country_zh, continent, role_en, role_zh, photo_url, photo_license, photo_contributor, created_at";
