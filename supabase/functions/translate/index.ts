// Opinion Wall — translate Edge Function (Deno, Supabase).
// On-demand translation of a reason into one of the 18 UI languages,
// cached in the public.translations table so the same post is only
// translated once. The original text is always kept and always shown
// first; the translation is an extra, clearly-marked layer.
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { target_type, target_id, lang } = await req.json();
    if (target_type !== "reason" || !target_id || !lang) {
      return json({ error: "target_type must be 'reason', with target_id and lang." }, 400);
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
    // Cache first.
    const { data: cached } = await supabase
      .from("translations")
      .select("text")
      .eq("target_type", target_type)
      .eq("target_id", target_id)
      .eq("lang", lang)
      .maybeSingle();
    if (cached?.text) return json({ text: cached.text });

    const { data: reason, error } = await supabase
      .from("reasons")
      .select("text, original_lang")
      .eq("id", target_id)
      .single();
    if (error || !reason) return json({ error: "Reason not found." }, 404);
    if (reason.original_lang === lang) return json({ text: reason.text });

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              `Translate the following user post into ${lang}. Translate faithfully, keep names as-is, do not add commentary, do not soften or strengthen opinions. Return only the translation.`,
          },
          { role: "user", content: reason.text },
        ],
        temperature: 0,
      }),
    });
    if (!res.ok) return json({ error: "Translation provider failed." }, 502);
    const out = await res.json();
    const text = (out.choices?.[0]?.message?.content || "").trim();
    if (!text) return json({ error: "Empty translation." }, 502);
    await supabase.from("translations").upsert({
      target_type, target_id, lang, text,
    });
    return json({ text });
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
