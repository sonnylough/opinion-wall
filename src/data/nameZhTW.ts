// Opinion Wall — Taiwan (zh-TW) Chinese names for foreign leaders.
// Mainland (zh-CN) and Taiwan use DIFFERENT transliterations for many
// foreign names — converting the mainland name to Traditional characters
// is not enough. E.g. Donald Trump is 唐纳德·特朗普 on the mainland
// but 唐納·川普 in Taiwan (Li, 2026-12-08). This map holds the Taiwan
// rendering, keyed by leader slug, ONLY where it differs from
// toTraditional(nameZh). Chinese leaders need no entry — their names
// are the same characters, and toTraditional handles them.
// Source: Wikidata zh-tw labels (labels.zh-tw), cross-checked against
// the mainland zh-cn label. A name is listed here only when the zh-tw
// label differs from toTraditional(nameZh) in more than character form.
export const TW_NAMES: Record<string, string> = {
  // Donald Trump — mainland 唐纳德·特朗普, Taiwan 唐納·川普 (Li's example).
  "donald-trump": "唐納·川普",
};
