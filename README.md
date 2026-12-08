# Opinion Wall — Production Build for Cloudflare Pages

**Domain:** opinionwall.net · **Framework:** Next.js 14 (App Router, static export) · **Backend:** Supabase (Auth + Postgres RPC) · **Status:** v1.0.0 — builds clean (390 static pages), serves from `out/`.

This is the production build of Opinion Wall, matching the Muse fullstack build (slug `zheng-zhi-guan-dian-ping-tai`, v74). It is **not** a copy of the Muse code — it is a fresh Next.js implementation of the same product spec. There is no Node server and no API route: every server-side rule lives in Postgres (Row Level Security + `SECURITY DEFINER` RPC functions in `supabase/schema.sql`).

## Launch plan: free first, charge later

- **Registration is free during the launch period (the first 1–3 months)** while the site gathers users and data. No payment is collected in this period.
- **Paid surfaces stay hidden** (`SHOW_PAID_SURFACES=false` in `src/lib/payments.ts`): no Supporter Pass button, no Support-rate trends block, no Stripe checkout. The site never shows a countdown or "limited-time free" wording anywhere — the popup sentence stays exactly: *"Registration is free NOW — help add the politicians who are still missing from the directory, and earn points for every contribution you make."*
- **When payments open (owner decision only):** create the three Stripe Payment Links, paste them into Cloudflare Pages environment variables, flip `SHOW_PAID_SURFACES` to `true`. No code change beyond the switch.
- **Contribution is free forever:** nominating, posting, tagging and suggesting portraits never cost money and never deduct points — not now, not after payments open.

## What is implemented (code level)

- **Homepage:** Global Politicians Reputation Ranking, **322 leaders**, US podium pinned on the default view — Trump, Vance, Warren, DeSantis, Newsom, Mamdani. Search by name (EN/ZH), continent-grouped nationality filter panel, 20 per page + Load more. Country names: **China PR** (中华人民共和国) vs **Republic of China** (中华民国), kept distinct everywhere; the word "Taiwan" never appears as a country name.
- **Leader detail:** photo (Wikimedia 250px thumb with initials fallback) + hexagon radar (pure SVG, 6 dimensions, neutral 50, dashed outline with no votes, click to enlarge) + style tags (3 votes to light up, top 3 gold) + PROS/CONS bar with S/A/B/C grade + two-column debate walls (supporters left, opponents right, red middle line) + like/dislike (+1, tap again to cancel) + follow-ups (Support / Rebuttal — never counted in PROS%) + report button + per-post Translate button + "Suggest a better portrait" button → the dedicated /upload-portrait page (direct local JPEG upload, fixed 1200×1600 — see the portrait standard below).
- **Portrait standard (Li, 2026-12-06; REVISED 2026-12-06 18:50 — the photorealistic rule is reversed; FIXED SIZE + JPEG-ONLY + DIRECT UPLOAD, Li 2026-12-06 22:11):** AI portraits must be a faithful likeness in a clearly illustrated / artistic portrait style (like a painted portrait) — never a photorealistic fake photo (deepfake / election-law risk), never a cartoon or caricature, no deliberate uglification, no beautification that changes the person's identity, no fake news scenes (protests, courtrooms, war, historical events), and text-to-image only (never redraw a copyrighted news photograph). Specs (FIXED): 3:4 portrait only, face centered and 50%+ of the frame, exactly 1200 × 1600 px, JPEG only, max 5MB, head-and-shoulders, plain neutral background, no text/watermark, never a copyrighted photo. Uploads go through the dedicated /upload-portrait page (logged-in only, `?leader=<slug>`; a name picker when no slug is given): the browser checks JPEG type, ≤5MB and exact 1200×1600 dimensions before uploading to the Supabase Storage bucket "portraits" (public read; the owner creates it — see §2c), then `suggest_portrait` stores the public URL for owner review. The standard + qualified-vs-unqualified examples + full contribution guidelines are on `/portrait-guide`, linked from the upload page and from Points §6. An approved AI portrait is shown on the leader page with "AI portrait · Contributed by @username" (stored on `leaders.photo_contributor`, set by `approve_portrait` from the suggester's display name); non-AI portraits are unchanged. Leaders with no photo show a small "+ 📷" badge on the initials card (homepage + detail page) that opens the upload page (+10 pts on approval). Before approving, the owner calls the `review-portrait` Edge Function (`supabase/functions/review-portrait`, needs `OPENAI_API_KEY` + deploy; the client helper is `reviewPortrait()` in `src/lib/supabase.ts`) — it first checks the JPEG dimensions itself (exactly 1200×1600, failing immediately without an AI call when wrong) and only proceeds when it passes; without the key the owner reviews manually. `revoke_portrait(p_leader_slug)` (owner-only) removes an approved portrait and claws back the +10 (never below 0). Migration `supabase/migrations/0003-ai-portrait-license.sql` adds the `AI-generated` license value + the `photo_contributor` column; migration `supabase/migrations/0007-portrait-review.sql` adds `revoke_portrait` — run both in the SQL Editor before pushing the frontend that uses them.
- **Posting:** one black POST button for everyone (stance comes from the 👍/👎 selector above, or is forced to the opposite camp during a rebuttal); the button text follows the stance. Source links are auto-detected (incl. unwrapping l.meta.ai / facebook / google redirect links). Limits: 1000 chars logged-in, 4000 for Pro/supporter, 280 anonymous. Anonymous users watch the 15s ad first; the 15 seconds are enforced **server-side** (`start_ad_watch` / `issue_ad_token` RPCs, server timestamps, one-time token, 2-minute TTL). The countdown in the player is display only. Anonymous hint under the buttons: *"Login and you won't need to watch the 15-second ad to post"* + **"Sign up now"** link. Header sign-up button is **"Sign up"** (no "now").
- **Anonymous posting ad gate:** bottom-right corner player, 15s wall-clock countdown top-left (15→0, starts at the tap), speaker bottom-right (mute/unmute), enlarge top-right (moves to center, larger; tap again to shrink), top line *"Please bear with the ads for 15 seconds, it helps keep the site running."*, one full-width advertiser link only. Videos are the real Civio (`civiolearn.com`) and Bosstich (`bosstich.com`) ads, 15.0s 720p, **default with sound** (muted=false, volume=1, play in the tap gesture; strict browsers get a "Tap to play with sound" retry, never a silent fallback). After 15s a small ✕ appears; closing unlocks the post buttons.
- **Auth:** real Supabase Auth (email + password). Disposable-email domains blocked at signup; max 2 accounts per device per 24 hours (server-checked `registration_log`); Turnstile widget on signup and login when the site key is configured (verified server-side by Supabase Auth). Header shows avatar + name after login (Morandi initial circle + verified check), click to enter `/profile`. Profile shows the real account row: two status blocks (**Novice reviewer · 0 XP** / **Ad-free · logged in**), points balance, level, post count, nominations, certification progress (n/5), points history, Pro expiry, and the **My posts** list. The homepage has **no** "My posts" entry.
- **Points — fully live, not just rules text:** valid nomination **+20**, approved portrait **+10**, reason reaching 10 likes **+15** — each writes a `contribution_events` row and adds to `accounts.points`. Profile shows the balance and the full history (time, reason, points). **100 points = 30 days Pro:** the redeem button on Profile is clickable at 100 points, spends 100 points (a −100 ledger entry) and extends `accounts.pro_until` by 30 days; below 100 it is greyed out and says exactly how many points are still needed. **Certified Contributor:** after 5 valid nominations `certified=true`, the 3-per-day nomination cap is lifted, Profile shows the n/5 progress and then "Certified Contributor ★". Points cannot buy votes and cannot buy ranking — the copy says so on the Points page and in Profile.
- **Nominations (/submit):** name or Wikipedia link only, verified live against the public Wikipedia / Wikidata APIs (page must exist, item must be a human, QID deduped); stored in `figure_nominations` (pending review). Country / role are filled back from Wikidata at owner review. No local image upload, ever.
- **Moderation (matches the Legal page; collapse, not block — Li, 2026-12-06):** ONLY a direct threat of violence is removed (a "true threat" is unprotected speech). Vulgar language, hate slurs, personal attacks and graphic content are NOT removed — they are automatically collapsed and labeled, and readers can still open them with one click (client keyword screen first, then the AI `moderate` Edge Function (`supabase/functions/moderate`, needs `OPENAI_API_KEY` + deploy; without the key, client screen + community review, nothing falsely blocked); a collapsed post counts as a violation for the strike system). B-level (corruption, bribery, rape, murder, treason, lying, sexual-life claims) runs the evidence flow — with a cited official source the post publishes normally with a source label, without one it publishes collapsed and labeled as an unsubstantiated allegation, and attaching a source publishes it normally; gentle subjective remarks ("a joke", "a clown") pass directly. Reports go into the `reports` table for owner review.
- **Trojan Horse / stance mismatch (Li, 2026-12-06):** the AI `moderate` function also judges the stance the text actually argues (`detected_stance`) — a reason that clearly argues the opposite of the picked stance is refused as "mismatch" (mixed posts, quoting criticism to refute it, sarcasm and ambiguous text pass). The composer shows a panel with a one-click "Switch to {stance} & resubmit" button (the ad token is not consumed by a refused post) and an "Edit my reason" button; the reason label names the camp ("Your POSITIVE reason (Support)" / "Your NEGATIVE reason (Oppose)") and the textarea border takes the camp colour (emerald #059669 / crimson #dc2626) — the POST button stays BLACK #111827 always (round 12 decision, NOT green/red). 2 consecutive mismatches on one device record 1 'mismatch' violation (`record_violation` RPC, `ow_mismatch_streak` in localStorage, reset on any successful post); automatic 3-strike enforcement is implemented (migration 0008, Li 2026-12-06): `record_violation` counts the caller's account + device violations together (logging out does not dodge the count) and at 3 inserts the device into `banned_devices` and sets `accounts.revoked = true` on a logged-in account; `post_reason` refuses a banned device / revoked account (`device_banned` / `account_revoked`, surfaced as a readable refusal in the composer) and login signs them straight back out with a suspension message; owner-only `unban_device` / `unban_account` RPCs undo a ban (one side at a time). Every post card has a "🚩 Wrong stance" flag next to Report; at 3 flags the client re-runs the AI stance check, and if it confirms a mismatch the reason is hidden (`hide_reason` RPC, which also records 1 'wrong_stance' violation against the AUTHOR) — hidden posts are excluded from the wall lists. Migration `supabase/migrations/0006-trojan-horse.sql` adds `reasons.hidden` + the `record_violation` / `wrong_stance_count` / `hide_reason` RPCs — run it in the SQL Editor before pushing the frontend that uses it (after 0003, 0004, 0005). **AI hexagon-dimension auto-filing (Li, 2026-12-06)** is implemented (migration 0008): the `moderate` function returns `dimensions` (0–2 of economy / diplomacy / leadership / trust / social / communication), the client maps the codes to the display labels (Economy, Diplomacy, Leadership, Public Trust, Social Policy, Communication), manual picks win, and the final dimensions are stored in `reasons.dimensions` via `post_reason` (10th param) / `edit_reason` (7th param) and shown as chips on the post card; when the AI is unavailable the dimensions stay empty and nothing breaks. The composer label still only says "shapes the public perception radar" — the auto-filing is silent, no "AI files it automatically" promise is shown. Known gaps: a violation recorded by `hide_reason` bypasses `record_violation` and so does not trigger the automatic ban, and `edit_reason` is not ban-checked (a banned user could still edit an existing post).
- **Edit/delete your own posts (Li, 2026-12-06):** the owner only (logged-in by `user_id`, anonymous by `device_hash`) sees Edit/Delete buttons on their post cards (detail walls, Debate Plaza, profile My posts). Edit changes the reason text + source link only — the stance cannot change (it is the vote). An edit re-runs the collapse check (`collapseFor`): an allegation without a source becomes collapsed + labeled, adding a source uncollapses it; a direct violent threat is refused. `edited_at` is set on every edit and the card shows a small "Edited" marker. Delete removes the row (the vote disappears, likes/dislikes and follow-ups go with it via FK cascade, a rebuttal quoting it survives with its quote header showing "Original post deleted"); after deleting, the user can post again on that leader. Points already awarded are NOT clawed back. Migration `supabase/migrations/0005-edit-delete-posts.sql` adds `reasons.edited_at` + `reasons.rebutting_deleted` + the `edit_reason` / `delete_reason` RPCs (ownership checked inside the functions) — run it in the SQL Editor before pushing the frontend that uses it (after 0003 and 0004).
- **Tags:** written in the author's own language, stored as `original_label` + `original_lang` + `labels` JSONB. Translation into all 36 UI languages needs a translation service key — until one is configured, tags are stored and shown in the original language only. Nothing is invented.
- **Translation:** per-post Translate button, original always kept and shown first. Served from the `translations` cache table, otherwise from the `translate` Edge Function (`supabase/functions/translate`). Without a translation key the button says honestly that translation is not configured.
- **36 languages:** EN (default), zh-CN, zh-TW, ES, FR, AR, RU, UK, FA, PT, IT, DE, HE, JA, KO, HI, TA, VI, TH, ID, TR, FIL, PL, NL, EL, RO, CS, HU, SV, NO, DA, FI, BN, UR, MS, MN. Single language everywhere, choice saved locally. Core UI strings are translated in all 36; any key not yet translated falls back to English (never a second language mixed on the same page). Japanese keeps Chinese kanji for Chinese leaders; Korean uses Hangul only (names fall back to English in this build — full ja/ko name tables are a content TODO).
- **"We need your help" popup:** auto-pops once on first homepage open, big title + the one sentence *"Registration is free NOW — help add the politicians who are still missing from the directory, and earn points for every contribution you make."* + "More detail" at the bottom → Points Rules. No "join us", no limited-time wording.
- **Legal:** 8 sections / 37 paragraphs, fully translated into all 36 UI languages (English is the authoritative source): Platform rules, Community rules, How moderation works, Advertising policy, Privacy policy, Terms of use / legal notice, Funding / Independence / Anti-Corruption, Section 230 disclaimer — plus the page header and the translated safety note.
- **Data checks:** `node scripts/check-data.mjs` asserts 322 leaders, no duplicate slugs/names, pinned top-6 order, no "Taiwan"/bare-"China", and sweeps the repo for placeholder language (localStorage is allowed only in `src/lib/device.ts` for the device id and the language choice).

## What is NOT connected yet (do not claim otherwise)

| Area | State in this build | To go live |
|---|---|---|
| **Supabase project** | Code is fully wired; **no real project exists yet** — no URL/key has been created, so no end-to-end live test has been run | Create the project (see setup below), run `schema.sql`, set env vars, redeploy |
| **Auth** | Supabase Auth wired; works only after the project exists | Supabase project + env vars; optionally turn off email confirmation (see below) |
| **Posts / votes / points** | All reads/writes go to Supabase; without env vars the walls are empty and write actions explain that the backend is not connected | Supabase project + seed the leaders (`seed-leaders.mjs`) |
| **Ad 15s enforcement** | Server RPCs written (`start_ad_watch` / `issue_ad_token`); enforced only once the project exists | Run `schema.sql` |
| **Stripe** | Payment Links read from env; paid surfaces hidden (`SHOW_PAID_SURFACES=false`); **no links exist, no charge** | After the free period: create 3 Payment Links in Stripe Live, paste into env, flip the switch |
| **Turnstile** | Widget + Supabase Auth captcha wiring done; **no keys exist** | Cloudflare Turnstile keys + enable in Supabase Auth settings |
| **Translation** | Edge Function written (`supabase/functions/translate`); **no API key, not deployed** | `supabase secrets set OPENAI_API_KEY=…` + `supabase functions deploy translate` |
| **AI moderation** | Rule wordlist only; **no AI connected** | Add an OpenAI key + deploy a `moderate` Edge Function (hook point documented in code) |
| **Portrait AI pre-review** | Edge Function written (`supabase/functions/review-portrait`, gpt-4o vision) + JPEG 1200×1600 dimension gate; **deployed, but this new version needs a redeploy** | Dashboard → Edge Functions → `review-portrait` → paste the new `index.ts` → Deploy function; create the `portraits` bucket first (see §2c) |
| **Google / X login** | Buttons say "coming soon" honestly | OAuth client IDs in Supabase Auth providers |
| **Wikidata refresh** | Seed data as of late 2026, curated; `supabase/seed-from-wikidata.mjs` fetches fresh P35/P6 data for review | Run + review before launch |

## Supabase setup (owner, one time)

### 1. Create the project
1. [supabase.com](https://supabase.com) → **New project** → name it `opinion-wall`, pick a region close to your users, set a strong database password (store it in a password manager, not in chat).
2. Wait for provisioning (~1–2 min).

### 2. Run the schema
Supabase Dashboard → **SQL Editor** → **New query** → paste the whole `supabase/schema.sql` → **Run**. It creates all tables, RLS policies and RPC functions (idempotent — safe to re-run). Then, in the same editor, mark yourself as owner (replace the email):
```sql
update accounts set is_owner = true where email = 'owner@example.com';
```
(Do this after your first signup, so your `accounts` row exists. Only the owner can approve nominations and portraits.)

### 2b. Apply later migrations (Quote-Rebuttal, 2026-12-06)
When a new file lands in `supabase/migrations/`, run it in the SQL Editor **before** pushing the frontend code that uses it. The Quote-Rebuttal migration is `supabase/migrations/0002-quote-rebuttal.sql` — it adds `reasons.rebutting_id` and replaces `post_reason` with an 8-param version. Safe to re-run. Later migrations, in order: `0003-ai-portrait-license.sql` (AI-generated license + `photo_contributor`), `0004-collapse-labels.sql` (`reasons.collapsed` + `collapse_label`), `0005-edit-delete-posts.sql` (`edited_at`, `rebutting_deleted`, edit/delete RPCs), `0006-trojan-horse.sql` (`reasons.hidden`, violation/strike RPCs), `0007-portrait-review.sql` (`revoke_portrait`), `0008-auto-mute.sql` (`accounts.revoked`, `reasons.dimensions`, automatic 3-strike ban + `check_ban_status` / `unban_device` / `unban_account`, 10-param `post_reason`, 7-param `edit_reason`). Run them in order; all are safe to re-run.

### 2c. Create the portraits Storage bucket (for direct portrait uploads)
Supabase Dashboard → **Storage** → **New bucket** → name `portraits`, **Public bucket ON** (anyone can read the portraits).
Then **Storage → portraits → Policies**:
- **SELECT (read):** public — allow `select` for `public` (anon + authenticated), so the public URLs work in `<img>` tags.
- **INSERT (upload):** logged-in users only — allow `insert` for role `authenticated`, so anonymous visitors cannot fill the bucket.
- No UPDATE / DELETE policies: uploads are immutable from the client (`upsert: false` in the code); the owner manages files from the Dashboard.
Without the bucket, `/upload-portrait` reports the upload failure honestly ("Upload failed: …") and nothing is submitted.

### 3. Authentication settings
Supabase Dashboard → **Authentication** → **Sign In / Providers** → **Email** is on by default.
- **Email confirmation:** for the fastest launch, turn **Confirm email** OFF (users can log in right after signup). If you keep it ON, signup shows "check your email" and login works only after the confirmation click — both paths are handled in the UI.
- **Turnstile (optional):** Authentication → **Bot Protection** → enable Turnstile and paste the Turnstile **secret** key (see "Still needed" below). The site key goes in env vars.

### 4. Seed the leaders
```bash
cp .env.example .env.local   # fill in the two Supabase values below
node supabase/seed-leaders.mjs   # upserts all 322 leaders by slug
```
This needs `SUPABASE_SERVICE_ROLE_KEY` (Dashboard → Project Settings → API → `service_role`, **secret** — never put it in a `NEXT_PUBLIC_` variable, never commit `.env.local`).

### 5. Environment variables in Cloudflare Pages
Pages project → **Settings** → **Environment variables** → add **both** in Production **and** Preview (see `.env.example` for the full list):
- `NEXT_PUBLIC_SUPABASE_URL` — Dashboard → Project Settings → API → Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — same page → `anon` `public` key
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` — when Turnstile is set up
- `NEXT_PUBLIC_STRIPE_SUPPORTER_MONTHLY_LINK` / `NEXT_PUBLIC_STRIPE_SUPPORTER_YEARLY_LINK` / `NEXT_PUBLIC_STRIPE_PRO_MONTHLY_LINK` — only when payments open
- Never add `SUPABASE_SERVICE_ROLE_KEY` or `TURNSTILE_SECRET_KEY` to Pages env vars — they are not needed by the static site.

### 6. Redeploy
Pages → **Deployments** → **Retry deployment** (or push a commit). Then run the test checklist below on the Pages URL.

## Still needed from the owner (nothing is invented)

1. **Supabase project + URL + anon key** — create the project, run `schema.sql`, paste the two values into Cloudflare Pages env vars (Production + Preview). Without these, auth/posting/voting/points show "backend not configured" and the walls stay empty.
2. **Stripe Payment Links** — only after the 1–3 month free period: Stripe Live → Payment Links → Supporter $2.99/mo, Supporter $19/yr, Pro $4.99/mo → paste the three URLs into env vars → flip `SHOW_PAID_SURFACES` to `true` in `src/lib/payments.ts`.
3. **Turnstile keys** — Cloudflare Dashboard → Turnstile → Add site (opinionwall.net) → site key into env vars, secret key into Supabase Auth → Bot Protection.
4. **OpenAI key (optional)** — `supabase secrets set OPENAI_API_KEY=…` + `supabase functions deploy translate moderate review-portrait`. Until then, Translate says it is not configured, moderation runs on the client keyword screen + community review, and portrait approvals are reviewed manually by the owner.
5. **Portraits Storage bucket + review-portrait redeploy** — create the `portraits` bucket (see §2c), then Dashboard → Edge Functions → `review-portrait` → paste the new `supabase/functions/review-portrait/index.ts` → Deploy function. Without the bucket, portrait uploads fail honestly on the upload page; without the redeploy, the old function (no size gate) keeps running.
6. **No end-to-end live test has been run** — there is no real Supabase project yet, so registration → posting → cross-device visibility has been verified at code level only. Run the checklist below once the project exists; do not announce the launch until it passes.

## Deploy to Cloudflare Pages (opinionwall.net)

### 1. Push to GitHub
```bash
cd opinion-wall-deploy
git init && git add . && git commit -m "Opinion Wall production v1.0.0"
git remote add origin https://github.com/<you>/opinion-wall.git
git push -u origin main
```
(`node_modules/` and `out/` are gitignored. Do not commit `.env.local`.)

### 2. Cloudflare Pages → Connect to Git
1. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → pick the repo.
2. **Framework preset:** Next.js (or None — the commands below are what matter).
3. **Build command:** `npm run build`
4. **Build output directory:** `out`
5. **Root directory:** `/` (repo root) — or `opinion-wall-deploy` if the repo contains other projects.
6. **Environment variables:** add the Supabase values from step 5 above (Production **and** Preview). The build itself needs none of them; the site reads them at runtime in the browser.
7. **Deploy.** First build takes ~1–2 min (390 static pages).

### 3. Test on the Pages URL first
Open `https://<project>.pages.dev` and run the checklist below **before** attaching the domain.

### 4. Attach opinionwall.net
1. Pages project → **Custom domains** → **Set up a custom domain** → enter `opinionwall.net`.
2. Cloudflare will show the DNS it needs. In **Namecheap** (domain registrar, order #221469782): go to **Domain List → Manage → Advanced DNS** and add the **CNAME** record Cloudflare shows (host `@` or `www` as instructed, pointing at `<project>.pages.dev`), or switch the domain to Cloudflare nameservers if Cloudflare asks for that instead. Do **not** delete existing records you do not recognise.
3. Wait for DNS to propagate (usually minutes, up to a few hours). Cloudflare issues the SSL certificate automatically.
4. Also add `www.opinionwall.net` as a second custom domain if you want both to work.

## Local test

```bash
npm install
npm run build          # must exit 0; 390/390 static pages
node scripts/check-data.mjs
python3 -m http.server 8321 --directory out   # or: npx serve out
```

## Test checklist (run on the Pages URL after Supabase is connected)

- [ ] Homepage loads, title is one line, top 3 are Trump, Vance, Warren; then DeSantis, Newsom, Mamdani.
- [ ] Search "Mamdani" finds him; country filter Asia shows no US pinning; China PR and Republic of China are separate entries.
- [ ] Trump detail: PROS/CONS bar + grade, radar under the photo, tags section, two-column walls **empty** ("No reasons yet — be the first to post."), no invented posts.
- [ ] Anonymous: buttons are gray "Watch 15 seconds ads to post"; hint + "Sign up now" link under them. Tap Watch → corner player bottom-right, countdown 15→0 top-left, speaker bottom-right, enlarge top-right moves to center, single full-width advertiser link. Sound plays by default. After 15s the ✕ appears; close → buttons turn green/red and the post goes through and **appears on a second device/browser** (cross-device visibility).
- [ ] Sign up with a disposable email (e.g. mailinator) is rejected; a third registration from the same device within 24h is rejected. Normal signup → header shows avatar + name (not "Sign up"/"Login"). Click name → Profile: three status blocks, stats, points history (empty at first), My posts list with the post just made. Homepage has no "My posts" entry.
- [ ] Login with wrong password fails; correct login works; logout clears the session.
- [ ] Vote: tap 👍 once → +1; tap again → cancelled; tap 👎 → flips. The count is the same on a second device.
- [ ] Follow-up: post a Support and a Rebuttal under a reason; both show, PROS% does not change.
- [ ] Report: report a reason → confirmation shown; a second report from the same device is a no-op (one per device per reason).
- [ ] Tag: add a tag in your own language → it appears with 1 vote; two more votes light it up; top 3 earn the gold badge.
- [ ] Nomination: submit a real name (e.g. via Wikipedia link) → verified against Wikidata and saved as pending; submit a non-person (e.g. a country) → rejected with a clear message; a 4th nomination in one day from a new account is rejected; after 5 approvals the account shows "Certified Contributor ★" and the daily cap is gone (owner approves via `select review_nomination('<id>', true);` in the SQL editor).
- [ ] Points: approved nomination adds +20 to the balance and to the points history; a reason reaching 10 likes adds +15 to its author; an approved portrait adds +10. At 100 points the Profile redeem button is enabled — redeem → 100 points spent (−100 in history), Pro expiry shows 30 days out; below 100 the button is greyed out and says how many points are still needed.
- [ ] Translate: open a post's Translate button in another language → translated text shows (or an honest "translation service is not configured yet" if no key); original is always kept.
- [ ] Switch language to 中文 / Español / 日本語 — UI switches to one language, no mixed text.
- [ ] First visit shows "We need your help" once; reload does not show it again.
- [ ] Legal page shows the 7 clauses incl. no political ads and no donations.
- [ ] Videos: `/ads/civio-ad.mp4` and `/ads/bosstich-ad.mp4` return 200, 15.0s, 720p.
- [ ] Paid surfaces stay hidden: no Supporter Pass button in the header, no Support-rate trends block on detail pages, no Stripe checkout anywhere.

## Known build gotcha (documented so nobody re-introduces it)

In Next 14.2.5 with `output: "export"`, a **server-component page that imports a client component from a shared file** (e.g. `login/page.tsx` importing `../auth`) makes static generation bail out on `searchParams` and hang until the worker times out — even after removing `useRouter`. Fix: make `login/page.tsx` and `signup/page.tsx` self-contained `"use client"` pages. Verified with a minimal repro. Do not re-share `auth.tsx` between pages.

Also: `supabase/functions/` holds Deno Edge Functions — they are excluded from the Next.js TypeScript check in `tsconfig.json`. Do not remove that exclusion.

## Repo layout

```
src/app/            Next.js App Router pages (/, /leader/[slug], /profile, /legal, /points, /login, /signup, /submit)
src/components/     Header, AdPlayer (15s corner player), PostComposer, Avatar, HelpPopup,
                    RadarChart (SVG hexagon), Tags, RebuttalThread, Turnstile, SupporterCard
src/data/leaders.ts 322-leader seed roster (deduped, pinned top-6)
src/lib/            i18n.ts (36 languages), store.tsx (Supabase-backed client state),
                    supabase.ts (client + RPC wrappers), device.ts (device id + language only),
                    moderation.ts (A/B wordlists, disposable-email list), payments.ts (Stripe links + switch)
public/ads/         civio-ad.mp4 (1.3MB), bosstich-ad.mp4 (1.5MB) — 15.0s, 720p, faststart
supabase/           schema.sql (tables + RLS + RPCs), seed-leaders.mjs (upsert by slug),
                    seed-from-wikidata.mjs, functions/translate/index.ts (Edge Function)
scripts/            check-data.mjs
```
