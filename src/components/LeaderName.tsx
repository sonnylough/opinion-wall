// Opinion Wall — leader name in the current UI language.
// - zh-CN / zh-TW / en: the name as-is (leaderName()).
// - ja: Chinese leaders (CN/TW) show kanji (nameZh); on the detail page
//   the katakana reading sits ABOVE the kanji as ruby (<ruby>/<rt>),
//   per Li 2026-12-08 ("片假名在汉字上方"). Other leaders show katakana.
//   Cards show kanji only (no ruby — too small).
// - Other non-Latin scripts (ko, ru, uk, ar, fa, he, hi, ta): the name
//   transliterated via the translate function (target_type "name",
//   cached server-side in the translations table, once per leader per
//   language). Chinese leaders are transliterated from the Chinese name,
//   everyone else from the English name.
// - Latin-script languages (es, fr, de, it, pt, vi): the English name
//   (names are the same in Latin script).
// While a transliteration is loading (first view in a new language, not
// yet cached), the English name shows — never a blank, never an invented
// name. If the translate service is unavailable, the English name stays.
"use client";

import { useEffect, useState } from "react";
import type { Leader } from "@/data/leaders";
import type { LangCode } from "@/lib/i18n";
import { leaderName } from "@/lib/store";
import { translateName } from "@/lib/supabase";

/** UI languages whose script is not Latin (names need transliteration). */
const NON_LATIN: LangCode[] = ["ja", "ko", "ru", "uk", "ar", "fa", "he", "hi", "ta"];

/** Page-load memo + in-flight dedupe so 20 cards don't fire 20 calls. */
const memo = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();

function isChineseLeader(l: Leader): boolean {
  return l.countryCode === "CN" || l.countryCode === "TW";
}

/** Transliteration source: the Chinese name for CN/TW leaders, else English. */
function nameSource(l: Leader): { text: string; sourceLang: string } {
  if (isChineseLeader(l) && l.nameZh) return { text: l.nameZh, sourceLang: "zh" };
  return { text: l.nameEn, sourceLang: "en" };
}

async function fetchName(l: Leader, lang: string): Promise<string | null> {
  const key = `${l.slug}:${lang}`;
  const hit = memo.get(key);
  if (hit) return hit;
  let p = inflight.get(key);
  if (!p) {
    const { text, sourceLang } = nameSource(l);
    p = translateName(l.slug, text, sourceLang, lang)
      .then((res) => {
        if (res.ok && res.data?.text) {
          memo.set(key, res.data.text);
          return res.data.text;
        }
        return null;
      })
      .catch(() => null);
    inflight.set(key, p);
    p.finally(() => inflight.delete(key));
  }
  return p;
}

export default function LeaderName({
  leader,
  lang,
  ruby = false,
}: {
  leader: Leader;
  lang: LangCode;
  /** Show katakana ruby above the kanji (detail page only, Japanese). */
  ruby?: boolean;
}) {
  const [trans, setTrans] = useState<string | null>(null);
  const needTrans = NON_LATIN.includes(lang);

  useEffect(() => {
    if (!needTrans) {
      setTrans(null);
      return;
    }
    const key = `${leader.slug}:${lang}`;
    const hit = memo.get(key);
    if (hit) {
      setTrans(hit);
      return;
    }
    setTrans(null);
    let live = true;
    fetchName(leader, lang).then((t) => {
      if (live && t) setTrans(t);
    });
    return () => {
      live = false;
    };
  }, [leader.slug, leader.nameEn, leader.nameZh, lang, needTrans]);

  // Japanese: Chinese leaders keep kanji; katakana ruby above on detail.
  if (lang === "ja") {
    if (isChineseLeader(leader) && leader.nameZh) {
      if (ruby && trans) {
        return (
          <ruby>
            {leader.nameZh}
            <rt>{trans}</rt>
          </ruby>
        );
      }
      return <>{leader.nameZh}</>;
    }
    return <>{trans ?? leader.nameEn}</>;
  }
  // Other non-Latin scripts: transliteration (English while loading).
  if (needTrans) return <>{trans ?? leader.nameEn}</>;
  // Chinese / English / Latin-script languages: the name as-is.
  return <>{leaderName(leader, lang)}</>;
}
