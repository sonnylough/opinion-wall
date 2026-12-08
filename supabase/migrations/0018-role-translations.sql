-- Opinion Wall — role (bio) translations (Li, 2026-12-07).
-- The translate function caches a leader's translated bio (title
-- line under the portrait) by leader slug, but translations.target_id
-- is uuid (reason ids only). Change it to text so slugs work as cache
-- keys (intake translations use the Wikidata QID as the key).
-- Existing UUID values convert to text losslessly. Safe to run twice.
-- Until this runs, role translations still work (the function returns
-- the translation) but are not cached server-side.
alter table translations alter column target_id type text;
