// Opinion Wall — translate Edge Function (Deno, Supabase).
// On-demand translation into one of the 36 UI languages, cached in
// the public.translations table so the same text is only translated
// once. The original text is always kept and always shown first; the
// translation is an extra, clearly-marked layer.
//
// target_type "reason": a user post, fetched from the reasons table
//   by target_id (reason uuid). Called from the browser via
//   supabase.functions.invoke("translate",
//   { body: { target_type: "reason", target_id, lang } }).
// target_type "name": a leader's name, transliterated into the target
//   language (Li, 2026-12-08: Korean UI shows Hangul names; Japanese UI
//   shows kanji + katakana ruby). Body: { target_type: "name", target_id
//   (leader slug), lang, text, source_lang }. The client sends the
//   Chinese name (source_lang "zh") for China PR / Republic of China
//   leaders and the English name (source_lang "en") for everyone else.
//   Cached the same way, so each leader is transliterated once per
//   language.
// target_type "tag": a short style tag, translated on demand when the
//   reader taps the translate button on the tag (Li, 2026-12-08).
//   Body: { target_type: "tag", target_id (tag uuid), lang, text,
//   source_lang }. Cached the same way, so each tag is translated
//   once per language.
//
// NOT deployed by default and NOT connected in the static build.
// Deploy (needs a Supabase project + an OpenAI key):
//   supabase secrets set OPENAI_API_KEY=<key>     # never commit the key
//   supabase functions deploy translate
// Without the key the function answers 503 and the client shows an
// honest "translation service is not configured yet" message — it never
// invents a translation.
//
// Called from the browser via supabase.functions.invoke("translate",
// { body: { target_type: "reason", target_id, lang } }).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Full language names for the AI prompt (Li, 2026-12-08): the prompt
// used to pass the bare ISO code ("Translate into hi"), and the AI did
// not reliably interpret it — it returned the original text unchanged
// (poisoning the cache for hi/ta) or a wrong-language rendering (Korean
// for a Hindi/Hebrew name transliteration). The full name is
// unambiguous. Unknown codes fall back to the code itself.
const LANG_NAMES: Record<string, string> = {
  "en": "English",
  "zh-CN": "Simplified Chinese",
  "zh-TW": "Traditional Chinese",
  "es": "Spanish",
  "fr": "French",
  "ar": "Arabic",
  "ru": "Russian",
  "uk": "Ukrainian",
  "fa": "Persian",
  "pt": "Portuguese",
  "it": "Italian",
  "de": "German",
  "he": "Hebrew",
  "ja": "Japanese",
  "ko": "Korean",
  "hi": "Hindi",
  "ta": "Tamil",
  "vi": "Vietnamese",
  "th": "Thai",
  "id": "Indonesian",
  "tr": "Turkish",
  "fil": "Filipino",
  "pl": "Polish",
  "nl": "Dutch",
  "el": "Greek",
  "ro": "Romanian",
  "cs": "Czech",
  "hu": "Hungarian",
  "sv": "Swedish",
  "no": "Norwegian",
  "da": "Danish",
  "fi": "Finnish",
  "bn": "Bengali",
  "ur": "Urdu",
  "ms": "Malay",
  "mn": "Mongolian",
};
const langName = (code: string) => LANG_NAMES[code] || code;

// True when the text is mostly Chinese characters. Used to catch the AI
// echoing/paraphrasing a Chinese source instead of translating it (Li,
// 2026-12-08): an exact-match guard is not enough, because the AI
// sometimes returns a slightly reworded Chinese version. A real
// translation into a non-Chinese language may keep a Chinese proper
// name, but it is never mostly Chinese.
const isMostlyChinese = (text: string): boolean => {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const total = text.replace(/\s/g, "").length;
  return total > 0 && cjk / total > 0.3;
};
// Targets whose script legitimately uses CJK/kanji characters, so the
// isMostlyChinese echo guard must NOT apply to them (Li, 2026-12-11):
// Japanese translations contain kanji, and a Chinese source translated
// into Japanese is kanji-heavy — the guard was rejecting valid Japanese
// as "came back in the source language". A pure echo is still caught by
// the exact-match check below.
const isKanjiScriptTarget = (code: string) =>
  code === "zh-CN" || code === "zh-TW" || code === "ja";
// True when a name transliteration came back in the wrong script (Li,
// 2026-12-08): the AI defaults to Korean Hangul for Chinese names even
// when asked for Hindi/Arabic/Persian/Russian. A correct transliteration
// is in the target language's own script.
const isWrongScriptName = (text: string, lang: string): boolean => {
  const hangul = (text.match(/[\uac00-\ud7af]/g) || []).length;
  const kana = (text.match(/[\u3040-\u30ff]/g) || []).length;
  const total = text.replace(/\s/g, "").length;
  if (total === 0) return false;
  if (lang !== "ko" && hangul / total > 0.3) return true;
  if (lang !== "ja" && kana / total > 0.3) return true;
  return false;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { target_type, target_id, lang, text, source_lang } = await req.json();
    if ((target_type !== "reason" && target_type !== "role" && target_type !== "name" && target_type !== "tag") || !target_id || !lang) {
      return json({ error: "target_type must be 'reason', 'role', 'name' or 'tag', with target_id and lang." }, 400);
    }
    const key = Deno.env.get("OPENAI_API_KEY") || "";
    if (!key) {
      return json(
        { error: "Translation service is not configured yet (no API key on the server)." },
        503,
      );
    }
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    // Cache first. A cached "translation" that is mostly Chinese for a
    // non-Chinese target is a poisoned row from before the fix — ignore
    // it and re-translate below (the upsert overwrites it). This makes
    // the function self-healing; no manual cache clear is needed.
    const { data: cached } = await supabase
      .from("translations")
      .select("text")
      .eq("target_type", target_type)
      .eq("target_id", target_id)
      .eq("lang", lang)
      .maybeSingle();
    if (cached?.text) {
      if (!isKanjiScriptTarget(lang) && isMostlyChinese(cached.text)) {
        // Poisoned cache row — fall through to re-translate.
      } else if (target_type === "name" && isWrongScriptName(cached.text, lang)) {
        // Poisoned name row (e.g. Korean cached for Hindi) — re-transliterate.
      } else {
        return json({ text: cached.text });
      }
    }

    // Source text: reasons come from the DB; roles and names arrive with
    // the request (the title as displayed — leaders may be static-only
    // rows with no DB row to fetch; names are transliterated from the
    // Chinese name for China PR / Republic of China leaders, otherwise
    // from the English name — the client picks the source).
    let sourceText: string;
    let sourceLang: string;
    if (target_type === "reason") {
      const { data: reason, error } = await supabase
        .from("reasons")
        .select("text, original_lang")
        .eq("id", target_id)
        .single();
      if (error || !reason) return json({ error: "Reason not found." }, 404);
      sourceText = reason.text;
      sourceLang = reason.original_lang;
    } else {
      sourceText = String(text || "").trim();
      sourceLang = String(source_lang || "en");
      if (!sourceText) return json({ error: `A source text is required to translate a ${target_type}.` }, 400);
    }
    if (sourceLang === lang) return json({ text: sourceText });

    const systemPrompt =
      target_type === "role"
        ? `Translate the following official job title into ${langName(lang)}. Keep proper names (person and place names) as-is, translate faithfully and briefly, return only the translation.`
        : target_type === "name"
        ? `Transliterate the following person's name into ${langName(lang)}. Use the standard transliteration used by Wikipedia and major news outlets in that language. For Japanese, use the standard Japanese on'yomi reading of the kanji as used by NHK and Japanese newspapers — for example, 习近平 is シュウ・キンペイ, never a pinyin-based reading such as シー・ジンピン. For Korean, use the standard Hangul rendering — for example, 习近平 is 시진핑. Return ONLY the transliterated name, no explanation, no extra words.`
        : target_type === "tag"
        ? `Translate the following short style tag into ${langName(lang)}. Keep it short and natural, like a label, return only the translation.`
        : `Translate the following user post into ${langName(lang)}. Translate faithfully, keep names as-is, do not add commentary, do not soften or strengthen opinions. Return only the translation.`;
    // One OpenAI call. Uses gpt-4o (Li, 2026-12-08): gpt-4o-mini
    // consistently echoed a Chinese source instead of translating it
    // into Hindi/Arabic for a specific post, even with an explicit
    // script prompt and a retry. gpt-4o translates it correctly.
    // Translations are cached, so each post is translated at most once
    // per language.
    const callOpenAI = async (prompt: string, input: string): Promise<string | null> => {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gpt-4o",
          messages: [
            { role: "system", content: prompt },
            { role: "user", content: input },
          ],
          temperature: 0,
        }),
      });
      if (!r.ok) return null;
      const o = await r.json();
      return (o.choices?.[0]?.message?.content || "").trim();
    };
    let outText = await callOpenAI(systemPrompt, sourceText);
    if (outText === null) return json({ error: "Translation provider failed." }, 502);
    if (!outText) return json({ error: "Empty translation." }, 502);
    // Retry once with a stronger prompt (Li, 2026-12-08): the AI
    // sometimes echoes a Chinese source instead of translating it into
    // Hindi/Arabic for a specific post, even though it translates other
    // posts into those languages fine. A retry that names the script and
    // forbids Chinese output fixes it; temperature 0 makes the first
    // attempt deterministic, so retrying the same prompt would not help.
    const badOutput = (t: string, src: string) =>
      (t === src && sourceLang !== lang) ||
      (!isKanjiScriptTarget(lang) && isMostlyChinese(t));
    if (badOutput(outText, sourceText)) {
      const retryPrompt =
        `${systemPrompt} You MUST write the translation in ${langName(lang)} using the ${langName(lang)} script and alphabet. Do NOT write in Chinese characters. Do NOT return the original text.`;
      const retryText = await callOpenAI(retryPrompt, sourceText);
      if (retryText) outText = retryText;
    }
    if (!outText) return json({ error: "Empty translation." }, 502);
    // Pivot fallback (Li, 2026-12-08): for a specific post the AI
    // echoes the Chinese source into Arabic even after the retry, while
    // the same post translates fine into English and other posts
    // translate fine into Arabic. Translate via the cached English
    // version instead (Chinese -> English -> target). Applies to
    // reason posts, role titles and tags alike — tags hit the same
    // echo problem (es/pt/ru came back in Chinese, 2026-12-08).
    // The pivot prompt matches the target type, not always the post
    // prompt.
    if (badOutput(outText, sourceText) && sourceLang !== "en" && lang !== "en") {
      const { data: enRow } = await supabase
        .from("translations")
        .select("text")
        .eq("target_type", target_type)
        .eq("target_id", target_id)
        .eq("lang", "en")
        .maybeSingle();
      if (enRow?.text) {
        const pivotPrompt =
          target_type === "tag"
            ? `Translate the following short style tag into ${langName(lang)}. Keep it short and natural, like a label, return only the translation.`
            : target_type === "role"
            ? `Translate the following official job title into ${langName(lang)}. Keep proper names (person and place names) as-is, translate faithfully and briefly, return only the translation.`
            : `Translate the following user post into ${langName(lang)}. Translate faithfully, keep names as-is, do not add commentary, do not soften or strengthen opinions. Return only the translation.`;
        const pivotText = await callOpenAI(pivotPrompt, enRow.text);
        if (pivotText && !badOutput(pivotText, enRow.text)) outText = pivotText;
      }
    }
    if (!outText) return json({ error: "Empty translation." }, 502);
    // Anti-poisoning guard (Li, 2026-12-08): if the AI returned the
    // source text unchanged, or text that is still mostly Chinese for a
    // non-Chinese target, do NOT cache it — a poisoned cache row is what
    // made Hindi/Tamil/Arabic posts untranslatable. Return an error so
    // the client keeps the original and the caller can retry; nothing
    // is stored.
    if (outText === sourceText && sourceLang !== lang) {
      return json({ error: "Translation came back unchanged." }, 502);
    }
    if (!isKanjiScriptTarget(lang) && isMostlyChinese(outText)) {
      return json({ error: "Translation came back in the source language." }, 502);
    }
    if (target_type === "name" && isWrongScriptName(outText, lang)) {
      return json({ error: "Transliteration came back in the wrong script." }, 502);
    }
    await supabase.from("translations").upsert({
      target_type, target_id, lang, text: outText,
    });
    return json({ text: outText });
  } catch (e) {
    return json({ error: String(e?.message || e) }, 500);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
