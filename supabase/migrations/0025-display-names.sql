-- Migration 0025 — every anonymous post gets a display name (Li, 2026-12-11).
-- "不要再出现匿名作为署名了": no post may show "Anonymous" as its author.
--
-- Until now a display name typed in the composer was device-local only
-- (localStorage); it was never stored server-side, so every other visitor
-- saw "Anonymous" on every anonymous post. This migration:
--   1. adds reasons.display_name + rebuttals.display_name,
--   2. redefines post_reason (0023 body, ads still disabled) and
--      add_rebuttal to accept and store p_display_name,
--   3. backfills a fitting generated name (matched to each post's
--      original language, all unique) onto every existing anonymous
--      reason (338) and rebuttal (1).
-- The client (pushed after this migration runs) sends the typed name or
-- an auto-generated one when blank, and renders display_name — with a
-- deterministic generated fallback so "Anonymous" can never render.

alter table public.reasons add column if not exists display_name text;
alter table public.rebuttals add column if not exists display_name text;

-- post_reason: 0023 definition + p_display_name (default null, so the
-- pre-0025 client keeps working until the new client is pushed).
drop function if exists public.post_reason(text, text, text, text, text, text, text, uuid, text, text[]);
create or replace function public.post_reason(
  p_leader_slug text, p_stance text, p_text text, p_original_lang text,
  p_source_url text, p_ad_token text, p_device_hash text,
  p_rebutting_id uuid default null,
  p_collapse_label text default null,
  p_dimensions text[] default '{}',
  p_display_name text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_leader uuid; v_uid uuid; v_limit int := 280; v_tier text; v_pro timestamptz;
  v_id uuid;
  v_target_stance text;
  v_collapsed boolean := false;
  v_dimensions text[] := '{}';
  v_display_name text := nullif(left(trim(coalesce(p_display_name, '')), 40), '');
begin
  if p_stance not in ('positive','negative') then
    return jsonb_build_object('error', 'Invalid stance.');
  end if;
  if char_length(trim(p_text)) < 10 then
    return jsonb_build_object('error', 'Please write at least 10 characters.');
  end if;
  if p_collapse_label is not null and p_collapse_label not in ('unsubstantiated','vulgar','personal_attack','graphic') then
    return jsonb_build_object('error', 'Invalid collapse label.');
  end if;
  v_collapsed := p_collapse_label is not null;
  select id into v_leader from leaders where slug = p_leader_slug;
  if v_leader is null then
    return jsonb_build_object('error', 'Leader is not in the database yet — the seed has not been run.');
  end if;
  if p_rebutting_id is not null then
    select stance into v_target_stance from reasons
    where id = p_rebutting_id and leader_id = v_leader and status = 'published';
    if v_target_stance is null then
      return jsonb_build_object('error', 'The post you are rebutting no longer exists.');
    end if;
    if v_target_stance = p_stance then
      return jsonb_build_object('error', 'A rebuttal must oppose the post it rebuts — pick the opposite side.');
    end if;
  end if;
  v_uid := auth.uid();
  if exists (select 1 from banned_devices where device_hash = p_device_hash) then
    return jsonb_build_object('error', 'device_banned');
  end if;
  if v_uid is not null and exists (select 1 from accounts where id = v_uid and revoked = true) then
    return jsonb_build_object('error', 'account_revoked');
  end if;
  select coalesce(array_agg(d), '{}') into v_dimensions
  from unnest(coalesce(p_dimensions, '{}')) as d
  where d in ('Economy','Diplomacy','Leadership','Public Trust','Social Policy','Communication');
  v_dimensions := v_dimensions[1:2];
  if v_uid is not null then
    select supporter_tier, pro_until into v_tier, v_pro from accounts where id = v_uid;
    if v_tier in ('supporter','pro') or (v_pro is not null and v_pro > now()) then v_limit := 4000;
    else v_limit := 1000; end if;
    if char_length(p_text) > v_limit then
      return jsonb_build_object('error', 'Post exceeds the ' || v_limit || '-character limit.');
    end if;
    if exists (select 1 from reasons where leader_id = v_leader and account_id = v_uid) then
      return jsonb_build_object('error', 'You have already posted on this leader. One post per person per leader.');
    end if;
  else
    if char_length(p_text) > 280 then
      return jsonb_build_object('error', 'Anonymous posts are limited to 280 characters.');
    end if;
    -- TEMPORARY (0023, Li 2026-12-09): ad-token checks removed while
    -- ads are disabled. p_ad_token is ignored.
    if exists (select 1 from reasons where leader_id = v_leader and device_hash = p_device_hash and account_id is null) then
      return jsonb_build_object('error', 'This device has already posted on this leader. One post per device per leader.');
    end if;
  end if;
  insert into reasons (leader_id, account_id, device_hash, stance, text, original_lang, source_url, status, rebutting_id, collapsed, collapse_label, dimensions, display_name)
  values (v_leader, v_uid, case when v_uid is null then p_device_hash else null end,
          p_stance, trim(p_text), p_original_lang, nullif(trim(coalesce(p_source_url,'')),''), 'published', p_rebutting_id, v_collapsed, p_collapse_label, v_dimensions,
          case when v_uid is null then v_display_name else null end)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'collapsed', v_collapsed, 'collapse_label', p_collapse_label);
end;
$$;
grant execute on function public.post_reason(text, text, text, text, text, text, text, uuid, text, text[], text) to anon, authenticated;

-- add_rebuttal: schema.sql definition + p_display_name.
drop function if exists public.add_rebuttal(uuid, text, text, text);
create or replace function public.add_rebuttal(
  p_reason_id uuid, p_kind text, p_text text, p_device_hash text,
  p_display_name text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid; v_id uuid;
  v_display_name text := nullif(left(trim(coalesce(p_display_name, '')), 40), '');
begin
  if p_kind not in ('support','rebuttal') then
    return jsonb_build_object('error', 'Invalid follow-up kind.');
  end if;
  if char_length(trim(p_text)) < 3 or char_length(p_text) > 500 then
    return jsonb_build_object('error', 'Follow-ups are 3–500 characters.');
  end if;
  if not exists (select 1 from reasons where id = p_reason_id) then
    return jsonb_build_object('error', 'Reason not found.');
  end if;
  v_uid := auth.uid();
  insert into rebuttals (reason_id, account_id, device_hash, kind, text, display_name)
  values (p_reason_id, v_uid, case when v_uid is null then p_device_hash else null end,
          p_kind, trim(p_text),
          case when v_uid is null then v_display_name else null end)
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;
grant execute on function public.add_rebuttal(uuid, text, text, text, text) to anon, authenticated;

-- Backfill: one fitting generated name per existing anonymous post,
-- matched to the post's original language, all unique. Only fills rows
-- that are still unnamed, so re-running is harmless.
update public.reasons r
set display_name = v.name
from (values
    ('00f242df-d73c-45db-a1c2-d6636431bbc9', 'Sabine Wagner'),
    ('025f5063-7ae7-42dc-9b0a-f0a5e716d759', '林芳'),
    ('03411e94-e2ac-460b-8922-9e05f5389f82', 'John Torres'),
    ('048a7337-d770-4dbd-8430-6228dc003fe8', 'Françoise Leroy'),
    ('063c393e-8be0-4b94-a677-04040afd5834', '赵磊'),
    ('06b2162c-06f8-4dfc-a26e-5ab9cde59365', 'William Thompson'),
    ('06bf6e59-d88c-4595-ad08-5933b3b568c7', 'Michael Gonzalez'),
    ('06ed4b74-61eb-404b-91ce-c435ec707da3', 'Daniel Wilson'),
    ('0859a9e5-b7dc-4d75-9c0f-988f3354c365', 'Patricia Adams'),
    ('089b54d0-f6d2-4052-ab57-13ae410e3715', 'João Martins'),
    ('093bdbb7-afca-476c-ad63-b6a3ff06171f', 'Laurent Martin'),
    ('09872924-52f5-40db-adf3-c8932e81ad97', 'Kimberly Taylor'),
    ('0b717879-cb10-402f-93a4-245131c01e55', 'Donald Hall'),
    ('0ba3b34d-41fc-4d80-955d-7af3831fc144', '青木千夏'),
    ('0bc90101-c2c0-49ec-a967-4b0044c4a93f', 'Emily White'),
    ('0ccc0319-e157-496d-b4be-d4038c1c3037', 'Emily Young'),
    ('0ceb21af-b637-43b6-81d8-59db7ba4344c', '藤田奈々'),
    ('0d622e95-c927-45ae-ba38-98fe688c4624', 'Paul Clark'),
    ('0e125de3-d8b2-4b3d-8e67-74f339ec2c65', 'Patricia Nelson'),
    ('0f88a03d-ff3d-4b0e-a245-fe523c5ce6bf', 'Karen Campbell'),
    ('0fec5529-e622-4af4-a8a7-1ae983e93f6d', 'Ashley Green'),
    ('108bd0bc-582c-41b8-88b7-a7bfffe9a8aa', 'António Silva'),
    ('11152da3-e747-43dc-aa00-34e29298229b', 'Anja Krüger'),
    ('1169092e-10a9-40c7-9f45-6ca1c740a30d', 'Timothy Lopez'),
    ('11d9b09b-f941-4cc4-a5e3-24c78283c9fa', 'Javier Jiménez'),
    ('1200bf53-5a86-4161-9a21-a31c680faa6d', 'Sarah Brown'),
    ('122fab16-9aa0-418d-908c-bd77c85afe5e', 'Steven Martinez'),
    ('160c3887-ff34-4712-b752-8fe6fea76d32', '윤예준'),
    ('18c4797e-f132-43cb-ad6d-242683c671ce', 'Sarah Sanchez'),
    ('18e4b80f-f462-4d71-b16e-534e0f976ea5', 'Wolfgang Klein'),
    ('19060d8f-cae3-4a5e-87da-567a41487dd8', 'Susan Robinson'),
    ('1949b9bf-c305-416c-924d-a8900a2d7374', 'Mary Martinez'),
    ('1949cf4a-7450-4c74-8807-442cdc68da8e', '青木健'),
    ('1983d703-a5f6-4d05-80b2-d5aed5c020f1', 'Olivier Lefebvre'),
    ('1c12ac84-870c-48f0-8347-cb802e7adff5', 'Timothy Johnson'),
    ('1c2da1ab-9b33-41d9-8418-a4bf34997cb5', 'David Rodriguez'),
    ('1cd778a2-319d-47bd-b164-6a02ebfa52e0', 'Pierre Simon'),
    ('1cfc33ba-5c6a-44a3-a118-65726629b1db', 'Margaret Wilson'),
    ('1d3ef6fb-09b6-4e6d-b454-b2dace1c5b2b', 'Kenneth Miller'),
    ('1f1976ac-aa54-4481-afe0-eb88b6e6b0a9', 'Donald Rodriguez'),
    ('20a87756-b480-479f-826e-bc281771198c', 'Kimberly Scott'),
    ('215b64e5-ab18-4638-9706-eefce91711d4', 'Philippe Petit'),
    ('2258c98f-4cde-4dd0-afa4-3fd2d8faa763', '三浦奈々'),
    ('227a9bd4-c782-4ddd-bca5-708a8aecf472', 'John White'),
    ('22f26c89-cbe2-4d79-b5d4-2982aa6d8448', 'William Wright'),
    ('244afc11-2b52-414e-aa4b-f6b1ed3b668d', 'Jessica Young'),
    ('25382704-4c6d-4a20-87ab-12bf20f55f25', 'Brian Nguyen'),
    ('270c8bdd-0548-416b-98b2-d43c34a0d64d', 'Birgit Hoffmann'),
    ('273161ea-0869-4a9d-b834-3df27ca6ac9b', '윤지민'),
    ('28163f49-275f-4486-887d-2c2ab8bfe4ea', 'Amanda Jones'),
    ('28665a41-e1e4-4dde-8d54-b987736cdda3', '林美穂'),
    ('28688433-5aa4-4d0c-8996-8dcd7e10c241', 'Dorothy Taylor'),
    ('287d3bae-b7ee-4f0b-b301-eeeb1a63255d', 'Deborah Garcia'),
    ('297cc023-15d9-4774-bd71-26c804e3eedd', 'Timothy Flores'),
    ('2ac7f74f-1dcd-4b81-95d4-734ca02940c2', 'Mark Adams'),
    ('2ae9757a-2ec1-4e2d-9385-7d37841ad73b', 'Alejandro Jiménez'),
    ('2c3da527-39f4-4eca-aa42-6a7746877d48', 'Véronique Moreau'),
    ('2d6111ba-cb4b-440e-a75c-9ca21d671f46', 'Brian Young'),
    ('2fc6be51-b8e4-4880-8711-f37f698f1a0a', 'Birgit Schwarz'),
    ('3056de09-9267-41f0-b575-b3da534d15ea', 'Nicolas Laurent'),
    ('320388d2-48f9-46f2-a1db-4947b000a476', 'Thomas Adams'),
    ('32645eed-6981-49df-b768-fb5fb1e1be54', '中川結衣'),
    ('3266dafb-d375-4a0f-b46d-8557f96c1bca', 'Sabine Schröder'),
    ('326af161-dcfb-41ee-827a-b0742adbff7f', 'Christine Bertrand'),
    ('3286df33-b884-4050-a56c-3884fcc53f5f', 'Lisa Martin'),
    ('32ffd98a-5dcd-4b14-87e0-46f49f3366d3', 'Matthew Harris'),
    ('33c200db-f9b4-49d9-9fc1-711717f74f24', 'Ashley Hernandez'),
    ('33f09cb7-16e2-4547-ade1-6005db9d11b9', 'Frédéric Leroy'),
    ('33fc807d-77b7-41d9-a823-e78008c767b8', 'Kimberly Martinez'),
    ('34e34f05-c979-46e6-8019-1010e2a6b991', 'Matthew Campbell'),
    ('354ca4b5-6d9a-4cd8-9c49-c66d1fdfecbb', 'Steven Lewis'),
    ('3597d0a4-60a8-4d63-aefa-408f11dde9d5', 'William Lewis'),
    ('36701479-09aa-4aa8-a1bf-0781968c6d83', 'Manuel Ferreira'),
    ('36c8fb8a-0341-4526-8928-0aefdbfb32db', '山田千夏'),
    ('37a351da-9137-4f4d-8d32-7079dd9eac31', 'Lisa Sanchez'),
    ('3958241b-84b8-4266-b922-7c618c2c54f1', 'Heike Hoffmann'),
    ('395bfdc2-7c81-433e-879b-1a4a93b12f1e', 'Steven Jones'),
    ('3a78a4d7-1246-4b25-bcd1-4d3102be30d8', 'Ashley Rivera'),
    ('3a81afd0-40bc-42c1-a2d9-8ea9770b3e4f', 'Richard Williams'),
    ('3af7592f-d491-4cfa-9fd4-44c996d89364', 'Melissa Clark'),
    ('3e737c03-4eb8-4e3e-b32d-c5e240509fd0', 'Linda Mitchell'),
    ('3f14d0d9-0f66-45f7-b3f3-b2ebc715f7e3', '山口浩二'),
    ('4013d7a2-a959-4fa1-8efd-2aebcb3e1359', '吉田四郎'),
    ('401f6ca3-fe24-483f-a33a-d433ddde070a', 'Uwe Schwarz'),
    ('402e73f9-ff28-4ac9-940d-6a5e608b5b69', 'Andrew Nguyen'),
    ('404c9320-a3f3-4b1b-8001-e257b260fff3', 'Donald Anderson'),
    ('407de774-17d3-48d1-b4a2-07136452be1c', 'Aurélie Laurent'),
    ('411afcf3-702d-47be-a19c-b09e2279ea86', 'Amanda White'),
    ('41dd0f46-d9a2-4f22-9377-ab866c089a1b', 'Alejandro Moreno'),
    ('42a2de71-701d-4df5-b44c-2426da3c5ef6', 'Véronique Robert'),
    ('44582139-ad79-4fb3-bd85-2785f69c9c5c', 'Isabelle Mercier'),
    ('44c16067-21c9-4d43-be97-66c40cc27fca', 'Sandra Taylor'),
    ('44fa53b0-53b3-4201-b74c-a32928bec407', '장하은'),
    ('4536a559-542c-4a3f-9330-6ada7b892e00', 'David Robinson'),
    ('470cf149-8fdd-4683-9ad5-589d3028514f', 'Elena Martínez'),
    ('471b211c-cb0f-4363-8c98-9cf4cdfc8997', 'Elizabeth Campbell'),
    ('48bd55da-c258-4b23-9e49-6b7338f18f9a', 'Linda Wilson'),
    ('4af3301a-d01d-4de7-b6bc-0ec1c8b9911a', 'Kevin Baker'),
    ('4b9a4f5e-3deb-4a50-9f26-7be2e5c9333a', 'Antonio García'),
    ('4bb6e3ea-9678-46f4-9b7f-7ee6cc3ac1b3', 'Deborah Wright'),
    ('4be32662-fe38-4654-9e8e-4e3c6b74c04b', 'Kevin Wilson'),
    ('4bffecc2-e84a-4314-9fc6-916ddba08b03', 'Linda Martin'),
    ('4de5e424-af2a-4f7a-a4c1-44d893ae96da', 'Steven Martin'),
    ('4e3d375b-6110-49fa-9d9f-f0df2bc71f54', '中村次郎'),
    ('4eafcfdb-1114-40f4-bbc3-3b2af5dec306', '斎藤隆'),
    ('4f10bc37-0ad9-4ff9-af9c-0a158c6ba0f1', 'Jessica Nelson'),
    ('4fb0b42a-ea1e-4e4f-827e-1e577cff31a2', '近藤五郎'),
    ('5006010b-c0a4-4103-9668-4e7c844d268d', 'Kevin Green'),
    ('5011e50f-886b-4b5c-8833-8561e6728b9d', 'Margaret Taylor'),
    ('50ecbf2c-5f90-4b7f-968b-1ad28db967c5', '青木誠'),
    ('50faa1fb-0e1b-4589-bdbf-fc916c023b74', 'Andreas Lange'),
    ('51a527a7-fd8f-4c3d-875f-985c283a24f7', 'Andrew Flores'),
    ('53e4f63d-4ccc-45aa-99f8-1bbe5c0e1de8', 'Amanda Moore'),
    ('54072bbd-8a04-4092-9b49-5f53670594e8', 'Sara Ferrari'),
    ('542ccbaf-da93-4d33-b103-804d79353d6d', 'Dorothy Hill'),
    ('547c1462-64b3-4136-886f-bd3e4dc79a69', 'Valérie Michel'),
    ('54ff1ac8-8f0a-4b55-822f-d5c2323da756', 'Karen Nelson'),
    ('5565028c-923b-40b2-828c-a6e317620284', 'Emily Moore'),
    ('55c5f122-86f4-4afd-8c62-6df21bd76cba', 'Anna Zielińska'),
    ('560f9280-4a98-4359-8208-018789d9b359', 'Gabriele Schmitt'),
    ('579779b1-9e26-4a80-bf8d-5efe398f852e', 'Nathalie François'),
    ('58f9d035-4c62-49e0-8d0b-6657ad861e3d', 'Dorothy Thomas'),
    ('590f2f5b-0ca2-44f9-840f-7ed7a2836550', 'Kenneth Taylor'),
    ('5a9dc963-9c91-44e4-b680-af198f460c4b', 'Michelle Wright'),
    ('5b0a3604-4107-4bf6-9314-c2f437c7f637', 'Paul Ramirez'),
    ('5ce09e8b-bd65-44e7-89cb-46095c0ecc5b', 'Michelle Rivera'),
    ('5e8fabd5-b0ea-4f6a-80b4-454c93f67069', 'Anthony Thomas'),
    ('5f761f98-496a-4bf2-b504-2b1fc665589a', 'Éric Durand'),
    ('6001b12a-db43-457c-b949-978073e28823', '임하린'),
    ('60dd37af-3402-4682-8bc1-27bf0670955a', 'Sandrine Michel'),
    ('60f2e219-9f59-46b1-b9a6-5803edc8c1a0', '신지아'),
    ('61420271-5a62-42fa-9187-68b59d88d043', 'Daniel Lopez'),
    ('618b0fbc-33b0-4b86-8d87-22f111566f90', 'William Thomas'),
    ('61d6ca29-79a2-4482-b357-e6479fae14d8', 'Pierre David'),
    ('639755d0-09b0-40b0-ad3a-465143ba8bd0', 'Kenneth Walker'),
    ('64db0383-41d6-4a90-8d6b-74175f5e1154', 'Markus Hoffmann'),
    ('653a3a95-23b5-40d5-b0b1-bfe62b6029f5', 'Anthony Clark'),
    ('65bfb862-9941-40a4-9de2-91a1e79ea30e', 'Sébastien Lambert'),
    ('6606fed9-cf60-4588-9924-ef2fa8da4463', 'Karen Walker'),
    ('662143f8-e9e8-4368-b1db-45cc953e3e43', 'William Harris'),
    ('6642846f-6701-4896-b19d-bbf0b376a63e', 'Donald White'),
    ('67076d07-ab50-41f7-a534-02bb01efb12c', 'Linda Rodriguez'),
    ('6718b40e-44ea-49c9-898f-bcba20ce179f', 'Robert Brown'),
    ('671b31c1-2338-4450-982e-8d2ef4d320f2', '王平'),
    ('67731d6d-bc27-4d86-881b-95cae470763b', '木村哲也'),
    ('67b2a4b8-659d-4eac-837a-0dd6987f6412', 'Pierre Roux'),
    ('6acb4a5f-bfdd-4960-b50a-f8eace2f00d3', 'Dieter Krüger'),
    ('6b02401e-9f99-4522-a713-f311b45fa8f2', 'Emily Walker'),
    ('6b51a346-e93c-4de5-94f5-7ab45cd4a2d7', 'Lisa Miller'),
    ('6b672774-c2a5-400b-ad8b-2f1be58c1a45', 'Joseph Thompson'),
    ('6c4a6db1-01ed-41a3-9b38-a666ae29ee21', 'Richard Lee'),
    ('6e27fc8c-1d97-4883-9311-d779da101de9', 'Jessica Hernandez'),
    ('6e551921-cf62-402e-ac01-41a845a6ac55', '森田拓也'),
    ('6e6a9db0-bd48-4a6b-8110-1a0ccacec3ac', 'Claudia Neumann'),
    ('6e86c4e2-2bf5-48fd-a263-4d791aca76e4', 'Elizabeth Walker'),
    ('6e9a6601-4fe9-407b-a247-0fbfd78bcc5b', 'Joseph Thomas'),
    ('6ed3fee7-72a9-4fc0-abcb-69dc7e2665e7', 'Kimberly Clark'),
    ('6f3dd342-cc25-4c4c-bfa1-096764487583', 'Nicolas Martin'),
    ('6f52b75d-1d4b-4c20-ab98-26ea7c930c96', 'Charles Thomas'),
    ('7030fe23-b4e4-4dc4-bd32-0cb7ef7ecff7', '木村あかり'),
    ('70b16673-d60a-498c-9676-cd4647a3ed4d', 'Dieter Richter'),
    ('7134febe-c8ef-4ed7-aaf6-651c6cec9045', 'Isabel Silva'),
    ('71e99ea3-67bb-4b2d-bd7e-3e70782f5f33', '권지아'),
    ('724e18fe-5969-40c3-b381-6dc6e8595d93', 'Sébastien Roux'),
    ('72776913-97ca-44e8-8708-5c6a968cc9c7', 'Daniel Moore'),
    ('7458179e-2762-4b42-a9c9-13a21004fef3', 'Anthony Nguyen'),
    ('74f963b9-3627-48a3-8708-d94ac31eb82d', 'Jennifer Sanchez'),
    ('7665cc5d-113c-41cf-8791-3006aa9795fc', 'Susan Baker'),
    ('77306a99-fc07-4096-8314-d673951cb4ea', 'Laurent Bertrand'),
    ('77a745c5-e5bd-442d-bbae-5c993f1ddde6', '高橋次郎'),
    ('77db158d-1893-4726-bb7c-dded0b772c2c', '坂本千夏'),
    ('79fae5c9-c49b-4f6a-9400-2a252e84794c', 'Peter Nagy'),
    ('7a0b3f37-334e-4bb3-8209-9e4e6cc8b25f', 'Gabriele Klein'),
    ('7ae121cf-f17d-4592-af49-20ea3c2c5ec6', 'Amanda Lopez'),
    ('7b4b958a-8ef2-495b-81bb-f76bfc85c694', 'Monika Zimmermann'),
    ('7b87bc40-599f-44c7-9380-f4f9adcff3f2', '王俊傑'),
    ('7dd41dbc-f745-4131-a311-97d1a8d74525', 'Joshua Sanchez'),
    ('7e757c6a-aaf5-482f-81e2-1a776af761a7', 'Paul Miller'),
    ('7f165a13-6e3f-4891-8205-7b1e4e9f7f53', 'Anja Lange'),
    ('809818b2-49ef-4dc3-97fa-5473117ff163', 'Sébastien Lefebvre'),
    ('81d43aa8-3e7f-4466-815a-8e95cb428433', 'Matthew Adams'),
    ('8261db38-ac8c-4c59-9c08-f307f8106f3e', '정서현'),
    ('834e727c-b642-4457-9b00-9b7f1d25e12f', 'John Jackson'),
    ('83c6925c-7390-4ba3-bc51-b561c6054c90', 'Hanne Andersen'),
    ('84ed373f-f73b-4be8-bda6-780fba9770a4', '刘雪'),
    ('86785559-baf2-4661-a8a0-75ced352d2df', '西村四郎'),
    ('870c29ea-58bc-4cd2-b8cb-a12e9f0c6efa', 'Jürgen Richter'),
    ('87576f78-447a-44b9-be66-62ce3ba6e6c2', 'Jennifer Hernandez'),
    ('89684f29-c539-4928-b7b4-111d8da169cd', 'Robert Martinez'),
    ('8ab8ef64-386d-453e-8b89-0f733f5026b3', 'Charles Sanchez'),
    ('8bf37a19-02df-4274-bcd3-3c1716351945', '前田真由'),
    ('8bff1732-8c90-41da-893c-fa0cda1d4b6e', '加藤健'),
    ('8c5e1dba-401b-4116-bfb7-ede7bece82c3', 'David Lopez'),
    ('8e958c90-203f-4672-bc73-2df487d54fe0', 'Timothy Nguyen'),
    ('8f9ff2f1-7d82-42cd-bfb2-eaa8b727e218', '田中さくら'),
    ('90650f86-95be-4429-abaf-0c0fb61a5cb1', 'Paul Hall'),
    ('90ee3b07-c3e7-4c62-8fec-34f10ce3f807', 'István Kovács'),
    ('9287dd8b-8c91-4199-bcd4-4f2fb0905cd0', 'Aurélie Durand'),
    ('929fb9f1-416b-40e1-abb4-134fd0fe8582', 'William Garcia'),
    ('92c0e884-8ed6-41e9-b75f-6fc82c148572', 'Dorothy Wright'),
    ('9477f6c4-7660-491b-94cb-1ad82f1912f5', 'Linda Clark'),
    ('9511bfb2-745e-4792-aa2e-75c14e097927', 'Sylvie Roux'),
    ('955d6ba9-c76b-49f0-8c88-5e4f367c859a', 'David Girard'),
    ('9654b2fa-48e3-4b3a-a343-739fc7af4831', 'Barbara Garcia'),
    ('994d8e48-5dee-4747-ac47-a5504c272523', 'Michel Bonnet'),
    ('996f5df2-438f-4fb7-bab4-8cdda55b2334', 'Linda Rivera'),
    ('9a039f5f-8ba9-4a2a-a4dc-32b843593af4', '최하린'),
    ('9a663ecd-3512-4843-924b-a822c05b08f0', 'Amanda Robinson'),
    ('9b055c19-7d40-4a76-a40d-fc0534d49a32', 'Michelle Nguyen'),
    ('9b12156a-2199-48e1-ac1a-57a87435a53a', 'Stéphane Dupont'),
    ('9bd80be4-345f-471b-ad25-0dc7136f62e7', '吉田美穂'),
    ('9c9fc463-9efd-444f-b612-fbedfe56fa1d', '井上麻衣'),
    ('9d7e443f-6e5a-4fd2-be73-8bad9e867a9e', '青木次郎'),
    ('9ebc1a06-5cf6-4c34-9701-5b8d575f4cb8', '赵桂英'),
    ('9f4df844-09e9-45f9-abe0-925d7c4b17c2', '조시우'),
    ('9f7d760b-39d8-4ae2-abaa-d38e4ae91898', 'Jennifer Baker'),
    ('9faaf8a7-72e1-46fb-a0cb-55870f258b68', '田中凛'),
    ('9fcaab87-d215-4732-8f10-8eca98f0afab', 'John Allen'),
    ('a02c7e74-fc94-41c7-8ad2-6fd97f82e346', 'George Martin'),
    ('a085ec27-fbd5-4d47-a1fc-98e2f465fae7', 'Betty Rodriguez'),
    ('a0cd7fa0-2153-4986-97b8-b70fdf872b48', 'Betty Wright'),
    ('a150fb01-0c6c-4774-b13b-abc717fb9349', '黃俊傑'),
    ('a1604480-67a0-401d-a4dc-dfcd618b4ca1', 'Richard Robinson'),
    ('a3e7c2c3-0165-4aaf-be8e-415e5bd752d8', 'Teresa Martins'),
    ('a4dbea29-8284-409f-8453-20e27e3f9e2f', 'Andreas Weber'),
    ('a4df3295-2d52-4c41-853d-eedffb52b6c1', 'Linda King'),
    ('a5817668-a790-444f-91dd-8f18650f99fa', '岡田雪乃'),
    ('a5b01625-6ee5-4440-906f-87acad343fbb', 'Charles Jackson'),
    ('a7994950-2275-414d-8b74-246a82caf74d', 'Steven Harris'),
    ('a8b4d41d-9b98-4443-812d-50999ad01fc8', '清水里奈'),
    ('a97aa798-b8f9-433c-a30f-41eaae0d7511', 'Angela Rossi'),
    ('a9946c5c-61e1-47fe-b35c-9801b3a8ec52', 'Andrew Gonzalez'),
    ('aac43780-a8f5-409b-9752-0bf307cddab5', '정지아'),
    ('aafb9d18-a3dc-4205-b771-59212127f92d', 'Carlos Ferreira'),
    ('ab318145-18be-4cda-8dc8-7f987d604f46', '李桂英'),
    ('ac17d608-3b9d-45e6-89ea-ab445b457248', 'Anthony Brown'),
    ('ac2d61d2-dfa3-4d6c-b13d-7c1bf9677919', 'Margaret Clark'),
    ('ad06c2af-8054-41b7-8af0-f71d4375868c', '藤田由美'),
    ('ad6b3e5f-842c-4d20-93ae-f4af74a28395', 'María Moreno'),
    ('b01e20b4-14c8-42e9-99b1-e3fb98664424', 'Michelle Moore'),
    ('b0612191-564d-4852-87bb-f834aa65e448', 'Melissa Moore'),
    ('b148e470-cebf-4309-988e-1cd98bbac019', 'Mary Wright'),
    ('b23d71c1-437d-4089-8e6f-8d34945780cf', 'Michael Taylor'),
    ('b2b4ac67-1262-4a2f-ad8e-b6ac17c5d11d', 'Jessica Sanchez'),
    ('b36fdff5-b833-4876-8f82-c14cc4876768', 'Thomas Wright'),
    ('b3cc23dc-fb6d-4164-a538-e3eb85626997', 'Fatma Demir'),
    ('b4486f5e-6b39-4594-8a8e-a07768a2305e', 'Thomas Jackson'),
    ('b51be251-5aba-4334-a83d-6a17b9491eda', 'Michael Thompson'),
    ('b6a3d834-ce53-4090-8f84-459770822ed6', 'Michelle Harris'),
    ('b77d439d-434c-4a78-83e3-0927f09922fe', 'Ole Johansen'),
    ('b8c3ef9d-a0a6-484f-8f8f-1845ae9fb503', 'Brian Brown'),
    ('b8e86478-1d9e-4585-9e46-e0de7002a0f0', '林四郎'),
    ('b94dd03d-d09a-4d99-81e3-423cd7330bf6', 'Manuel Pérez'),
    ('b9a34ee0-1b7a-4357-a9c4-b44e1582ba91', 'Anthony Miller'),
    ('ba7fc2dc-6f5a-42d3-b95f-0b34bca22fc2', 'Margaret Nguyen'),
    ('bbddb99a-53fe-4251-a6c8-562940016e52', 'Hendrik de Boer'),
    ('bd8bd3e0-09a7-4f14-acda-1dd07b9f032f', 'Олександр Шевченко'),
    ('bda6b181-fa97-4904-af4c-c6fdef5fb9df', '石井麻衣'),
    ('bf83e3aa-2f1c-49c6-8bbf-fe91f26e1577', 'Karen Nguyen'),
    ('bf9e3a42-fe76-4a24-ba1b-8c6b1b3c6c30', 'Donald Mitchell'),
    ('c1b9813e-4165-4cfa-8d27-0d799115b88a', '三浦一郎'),
    ('c27906e8-0716-4e40-aa57-70b8a075948a', 'John Davis'),
    ('c2f2abde-bdcf-40ca-86ff-5089fb01db92', 'Susan Rivera'),
    ('c2fc096a-28d4-458f-be6c-788fd53992bf', 'Elizabeth Moore'),
    ('c3c1166e-2708-4e65-96c3-231d523b1301', 'Joshua Moore'),
    ('c45c7a16-1873-46b7-8faf-23b45d882925', 'Ralf Weber'),
    ('c4edb04f-ae2d-47b4-8b1f-2981abcc7e88', '佐藤浩二'),
    ('c86d36a8-bc89-4878-b7ac-260421e10881', 'Sandra Thomas'),
    ('c8b3b98e-b1cc-4b45-b12a-ded49c1fdfa4', 'Kenneth Smith'),
    ('c8d6505c-8b2f-4d0e-872e-f56bbcfeeb26', 'Joshua Hall'),
    ('c9cad5fc-6659-4cea-81fa-6244d8a2b902', 'Thomas Lewis'),
    ('ca1f4c92-600a-46fb-a6e3-af16366f4976', 'Betty Sanchez'),
    ('ca479538-a541-42e2-90c2-3e1adf88992d', 'Ashley Taylor'),
    ('ca82e9df-c94d-46c1-864b-b72970191bef', '王欣怡'),
    ('cb041a14-ceac-4c9f-9381-6b776ee5889a', 'Deborah Adams'),
    ('cb1c0ad0-b30e-4193-8a21-0381cf6daad5', 'Sandra Smith'),
    ('cbd1f983-93a9-4022-9cc9-4a8ac8116cd8', 'Andrew Green'),
    ('cc251679-fabc-4bdb-bdfa-1ffc85237740', '장도윤'),
    ('cd06c60e-f5ba-41e1-a514-3dc14b12bc58', 'Karen Gonzalez'),
    ('ce6218ea-b0d7-4dd1-a47f-e278af9419a4', 'Timothy Walker'),
    ('d24961e1-c338-41d6-9831-3f13208bfd52', 'James Wilson'),
    ('d36e059d-254d-477d-b292-31e838d5cead', 'Betty Young'),
    ('d432465e-e393-4ff3-a0d9-edef17497a96', 'Michelle White'),
    ('d4c99616-d179-48cb-8104-3b093de7a476', 'Patricia Nguyen'),
    ('d4ed484d-0725-4d64-a21b-4694ccc8d2c0', 'Dorothy Torres'),
    ('d6ac7a51-df5b-4da3-a03f-69a6e8753e49', 'Per Johansson'),
    ('db01d163-d90e-4d71-b3d5-308c18cbf46d', 'Richard Taylor'),
    ('db0d6975-7d25-4861-95b4-48b06af8499e', '강서연'),
    ('dbcae8fb-5c76-4a5e-af95-0102ac3f80c1', 'Robert Lewis'),
    ('dc395348-2dfe-429f-a5e3-21882aa5bbe7', '藤田修平'),
    ('dcfca83b-672a-4218-b9fe-7522d55ab8d8', 'Markus Schneider'),
    ('dd632355-b7c5-4dd8-bada-c46bd809eb88', 'Richard Hill'),
    ('dd82eb8c-7d22-47a2-a03e-14cf477a1bf1', '許佳穎'),
    ('de382719-9eee-4336-b626-b15f06a5ad5c', 'Mark Thompson'),
    ('e04cf17d-7d1d-46ae-ac63-79a190da81cb', 'Steven Adams'),
    ('e1925d6a-5db5-4d85-822d-2a13d098ba15', 'Alejandro Martín'),
    ('e22b4293-f1c8-49ad-9d8b-043a81edc490', 'Сергей Смирнов'),
    ('e2368c62-d97e-4eab-9569-db32cfe784a5', 'Donald Martinez'),
    ('e399e12d-0d16-45a4-8d29-b575a5a8ad66', '井上葵'),
    ('e4d38c5e-a039-4225-b3f2-3e4ffae5cb69', 'Anthony Johnson'),
    ('e5c6c547-5bd3-451e-a953-f4f4b95c8166', 'Andrew Miller'),
    ('e69d1157-5a33-49ab-8c9f-f25381529511', 'James Baker'),
    ('e830bd68-d685-4670-8317-5a8dd589c764', 'Mark Hernandez'),
    ('e954a8e9-4bd9-4695-b04e-14b3656674ee', 'Lisa Lopez'),
    ('e9a1ef7e-8e8c-48ff-85b2-ce3c66c23d91', 'Betty Hall'),
    ('ea10006b-3e98-4395-b4f7-8757a85e4c2a', '林哲也'),
    ('eb39c1db-8507-463a-bd27-529b68912f5b', 'Amanda Torres'),
    ('eba9e77d-be0c-4d97-abb7-0fcabb135d6b', 'Matthew Lee'),
    ('ebb6274b-37fa-4e1d-bd5d-aa843193faf4', 'Carlos Fernández'),
    ('ecb79b9a-cb8b-4cff-81c1-fe985b3a3da9', 'Betty Robinson'),
    ('edfca179-3de8-417c-a446-024bb25aa110', 'Dorothy Rivera'),
    ('ef646bbc-f13b-4daf-b9c2-f436f23f821e', 'Steven Torres'),
    ('ef7e2b9c-81de-4033-bc08-45e42801e796', 'Kevin Nelson'),
    ('efa8f789-49d9-4130-822c-9c321e81c4fc', '池田葵'),
    ('f0d80a8e-f8ff-48ed-8340-2d5b45811f43', 'William Robinson'),
    ('f238f087-80b6-463b-b439-ad40e53c7752', 'Andrew Nelson'),
    ('f301ece3-10a0-4707-827a-7a1311a5dfa9', '藤原千夏'),
    ('f3b32fcb-8617-4bba-9aef-785477c0e5cc', 'Timothy Williams'),
    ('f4d16eae-72db-484c-8040-9ef70debc910', 'Hendrik de Jong'),
    ('f56d4b8d-2f69-41e8-8fe2-2ecda578fc1c', 'Stefan Schulz'),
    ('f5d97191-7d1c-4ed5-a386-655915870fe4', 'Ashley King'),
    ('f62e09c6-74e3-4d3e-905a-239931fb3e23', 'Linda Davis'),
    ('f6f5655b-ba8d-4a25-93c9-ddc56105054d', 'Wolfgang Richter'),
    ('f7ac316f-c8b1-47e4-b307-df28da5645af', '이시우'),
    ('f7ad1c2f-dab8-4639-b6e3-e1a6990e2a8b', 'Françoise Lambert'),
    ('f80c955a-3178-4f99-9db8-5718db94fb88', 'Sandra Lewis'),
    ('f8681e0c-361b-42e9-8a3c-1c4b9bbe8951', '渡辺真理'),
    ('f8d632d4-a468-4877-a2a6-c9e381acb02c', 'Mary Campbell'),
    ('f9059107-cf55-4090-8604-96b218f955e6', 'Andrew Clark'),
    ('f9a69e73-269e-4849-9c56-95f93b350cdc', '木村翔太'),
    ('fa671f6d-1524-4322-9bf9-77391cc1829d', '박지아'),
    ('fa977d8c-9602-4dfe-a2f4-cb0389b58834', 'Amanda Allen'),
    ('faf4a955-b4f9-4288-bc36-c40e28321e74', 'Sébastien Mercier'),
    ('fbe744f0-05d2-4271-ae6e-03a9cac33df6', 'Amanda Campbell'),
    ('fc81b524-5d6e-4353-84ed-caf5690460fa', 'Ashley Brown'),
    ('fd1ec7f7-09be-4c61-a62a-b068f3a21649', 'Margaret Perez'),
    ('fe915a1c-41e3-4422-a9f6-05b7993c3c5e', '三浦哲也'),
    ('ffaed610-fedb-491e-ac34-0d0ba2a71e8d', 'Donald Ramirez')
) as v(id, name)
where r.id = v.id::uuid
  and r.account_id is null
  and r.display_name is null;

update public.rebuttals r
set display_name = v.name
from (values
    ('5d7858df-f920-46e5-87c5-93b4780e2ae6', 'Elizabeth Lopez')
) as v(id, name)
where r.id = v.id::uuid
  and r.account_id is null
  and r.display_name is null;
