-- =====================================================================
--  #MadeRealHere story backend (Supabase / Postgres)
--  Paste this whole file into Supabase > SQL Editor > New query, and Run.
--  Safe to run again: it updates the rules and skips stories that already exist.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- stories ----------
create table if not exists public.stories (
  id          text primary key default gen_random_uuid()::text,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  source      text not null default 'visitor' check (source in ('visitor', 'campaign')),
  chapter     text not null check (chapter in ('culture', 'growth', 'pride', 'innovation', 'purpose', 'impact')),
  name        text not null check (char_length(name) between 1 and 60),
  role        text not null default '' check (char_length(role) <= 80),
  quote       text not null check (char_length(quote) between 1 and 200),
  look        jsonb not null default '{}'::jsonb check (pg_column_size(look) < 4000),
  scene       jsonb check (scene is null or pg_column_size(scene) < 200),
  sort        integer not null default 0,
  edit_key    text check (edit_key is null or char_length(edit_key) between 20 and 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists stories_status_idx on public.stories (status, sort, created_at);

-- ---------- admins: people allowed to approve, edit and delete ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security; -- no policies: only this SQL editor can change the list

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- the secret key a visitor's device sends to change or withdraw its own submission
create or replace function public.request_edit_key() returns text
language sql stable as $$
  select coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-edit-key', '');
$$;

create or replace function public.owns_story(sid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.stories s
    where s.id = sid and s.edit_key is not null and s.edit_key = public.request_edit_key()
  );
$$;

-- visitors can never approve their own story: anything they add or change goes back to "pending"
create or replace function public.stories_guard() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if current_user = 'anon' then -- requests from the public website
    if tg_op = 'INSERT' and new.edit_key is null then
      raise exception 'edit key required';
    end if;
    new.status := 'pending';
    if tg_op = 'UPDATE' then
      new.edit_key := old.edit_key;
      new.source := old.source;
      new.sort := old.sort;
      new.created_at := old.created_at;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists stories_guard on public.stories;
create trigger stories_guard before insert or update on public.stories
  for each row execute function public.stories_guard();

-- ---------- who can do what ----------
alter table public.stories enable row level security;

revoke all on public.stories from anon, authenticated;
-- visitors: read approved stories (never the edit keys), submit new ones, change or withdraw their own
grant select (id, chapter, name, role, quote, look, scene, sort, source, created_at) on public.stories to anon;
grant insert (id, edit_key, chapter, name, role, quote, look, scene) on public.stories to anon;
grant update (chapter, name, role, quote, look, scene) on public.stories to anon;
grant delete on public.stories to anon;
-- signed-in admins: everything (the policy below checks they are on the admin list)
grant select, insert, update, delete on public.stories to authenticated;

drop policy if exists stories_public_read on public.stories;
drop policy if exists stories_submit on public.stories;
drop policy if exists stories_owner_update on public.stories;
drop policy if exists stories_owner_delete on public.stories;
drop policy if exists stories_admin_all on public.stories;

create policy stories_public_read on public.stories for select to anon
  using (status = 'approved' or public.owns_story(id));
create policy stories_submit on public.stories for insert to anon
  with check (status = 'pending' and source = 'visitor');
create policy stories_owner_update on public.stories for update to anon
  using (public.owns_story(id)) with check (status = 'pending');
create policy stories_owner_delete on public.stories for delete to anon
  using (public.owns_story(id));
create policy stories_admin_all on public.stories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- the campaign's stories, already approved ----------
insert into public.stories (id, status, source, chapter, name, role, quote, look, scene, sort) values
  ('sandeep-s', 'approved', 'campaign', 'culture', 'Sandeep S.', 'Senior Manager', '“*Rejoining* Capgemini felt like a long-awaited *homecoming.*”', '{"skin":"#c08354","hair":"short","hairColor":"#16110e","beard":"short","outfit":{"type":"polo","color":"#efe6d3"}}'::jsonb, '["#2e4a32","#5b3b25"]'::jsonb, 10),
  ('rochell-fernandes', 'approved', 'campaign', 'growth', 'Rochell Fernandes', 'ER&D Strategic Partnerships Manager', '“I *learnt* to be *comfortable* with not *knowing* everything.”', '{"skin":"#d39b74","hair":"bun","hairColor":"#2b1a12","bindi":true,"lips":"#a3243b","glasses":{"color":"#d7a39a","shape":"round"},"outfit":{"type":"saree","color":"#0f6f73","accent":"#6b1f2e","accent2":"#c9a24a"}}'::jsonb, '["#5a3f2c","#1f2c3b"]'::jsonb, 20),
  ('rutika-gaikwad', 'approved', 'campaign', 'pride', 'Rutika Gaikwad', 'Workday Consultant', '“From *entering* a whole new world of technical HR to *growing* into a Consultant, I am *proud* of how far I have come.”', '{"skin":"#d9a47c","hair":"long-straight","hairColor":"#140f0d","lips":"#d0504a","earrings":{"style":"stud","color":"#f4efe6"},"outfit":{"type":"top","color":"#8c2f24"}}'::jsonb, '["#b5612f","#2b2a33"]'::jsonb, 30),
  ('anwita-bhure', 'approved', 'campaign', 'innovation', 'Anwita Bhure', 'Data Scientist', '“*Started* with social listening, never imagined it would lead me to AI.”', '{"skin":"#c48a60","hair":"shoulder-layered","hairColor":"#2a1b14","smile":"big","outfit":{"type":"tshirt","color":"#1b1b1f"}}'::jsonb, '["#3a5a78","#16243a"]'::jsonb, 40),
  ('anthony-johnson', 'approved', 'campaign', 'purpose', 'Anthony Johnson', 'IT Manager', '“Happy to say, I''ve *become* the *best version* of myself here.”', '{"skin":"#7a4a2e","hair":"short","hairColor":"#0f0b09","beard":"short","outfit":{"type":"shirt","color":"#f2b8c6"}}'::jsonb, '["#5b5d66","#1d2330"]'::jsonb, 50),
  ('navin-malhotra', 'approved', 'campaign', 'purpose', 'Navin Malhotra', 'Program Manager', '“I *discovered* a new sense of *purpose* helping clients address *sustainability* challenges.”', '{"skin":"#a86a44","hair":"short-curly","hairColor":"#141010","beard":"stubble","glasses":{"color":"#d0304e","shape":"square"},"outfit":{"type":"tshirt","color":"#ef8a2a"}}'::jsonb, '["#2b3a4c","#0f1724"]'::jsonb, 60),
  ('anitha-raman', 'approved', 'campaign', 'impact', 'Anitha Raman', 'Capability Manager', '“It has been a *rewarding* experience to create *impact* beyond project delivery.”', '{"skin":"#b57a52","hair":"long-wavy","hairColor":"#120e0c","bindi":true,"lips":"#b4475b","earrings":{"style":"drop","color":"#5aa06a"},"outfit":{"type":"kurta-dupatta","color":"#d9a22e","pattern":"dots","accent":"#147c8a","accent2":"#6b2a1e"}}'::jsonb, '["#2f6138","#10291c"]'::jsonb, 70),
  ('smita-kumar', 'approved', 'campaign', 'impact', 'Smita Kumar', 'Agentic AI & Cloud Learning Manager', '“While I helped shape *careers*, every learner was *shaping* me too.”', '{"skin":"#c88d66","hair":"shoulder-curly","hairColor":"#1e1410","hairTip":"#9a5a2c","lips":"#c23a4a","glasses":{"color":"#141414","shape":"square"},"lanyard":true,"outfit":{"type":"blazer","color":"#1c1c20","accent":"#f4f4f4"}}'::jsonb, '["#4a4f5a","#161a22"]'::jsonb, 80),
  ('olive-saha', 'approved', 'campaign', 'impact', 'Olive Saha', 'Process Lead', '“I went from *delivering* the work to *leading* the people who make it happen.”', '{"skin":"#a36a45","hair":"short","hairColor":"#141010","beard":"full","lanyard":true,"outfit":{"type":"shirt","color":"#1f2f5c","pattern":"ditsy"}}'::jsonb, '["#355a70","#122031"]'::jsonb, 90),
  ('sanjay-das-chowdhury', 'approved', 'campaign', 'impact', 'Sanjay Das Chowdhury', 'Global Communication and Transformation Manager', '“One *opportunity* took me from training rooms to managing *global transformation.*”', '{"skin":"#c08458","hair":"short-up","hairColor":"#16110e","outfit":{"type":"kurta-vest","color":"#efe4cf","pattern":"print","accent":"#c4232b","accent2":"#1a1a1a"}}'::jsonb, '["#2f78c0","#2f5b2b"]'::jsonb, 100)
on conflict (id) do nothing;
