-- Thương Về: database setup for the Map of love and love letters.
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- First replace YOUR_ADMIN_EMAIL (4 places) with the email you will use to sign in to admin.html.

create extension if not exists pgcrypto;

-- Map check-ins: a city, the story key and an optional self-reported amount (shown only as totals). No names.
create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  story text not null check (story ~ '^[a-z]-[a-z0-9-]{2,110}$'),
  city text not null check (char_length(city) between 2 and 60),
  created_at timestamptz not null default now()
);
alter table public.checkins add column if not exists amount bigint default 0 check (amount between 0 and 100000000);
alter table public.checkins enable row level security;
drop policy if exists "anyone can read check-ins" on public.checkins;
create policy "anyone can read check-ins" on public.checkins for select using (true);
drop policy if exists "anyone can add a check-in" on public.checkins;
create policy "anyone can add a check-in" on public.checkins for insert with check (true);
drop policy if exists "admin can delete check-ins" on public.checkins;
create policy "admin can delete check-ins" on public.checkins for delete
  using ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL');

-- Love letters: always saved as "pending" until the admin approves them.
create table if not exists public.letters (
  id uuid primary key default gen_random_uuid(),
  story text not null check (story ~ '^[a-z]-[a-z0-9-]{2,110}$'),
  story_name text check (char_length(story_name) <= 120),
  name text check (char_length(name) <= 40),
  place text check (char_length(place) <= 60),
  body text not null check (char_length(body) between 10 and 800),
  status text not null default 'pending' check (status in ('pending','approved','rejected','sent')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
alter table public.letters enable row level security;
drop policy if exists "public sees approved letters" on public.letters;
create policy "public sees approved letters" on public.letters for select
  using (status in ('approved','sent') or (auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL');
drop policy if exists "anyone can send a pending letter" on public.letters;
create policy "anyone can send a pending letter" on public.letters for insert
  with check (status = 'pending' and reviewed_at is null);
drop policy if exists "admin can review letters" on public.letters;
create policy "admin can review letters" on public.letters for update
  using ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL');
drop policy if exists "admin can delete letters" on public.letters;
create policy "admin can delete letters" on public.letters for delete
  using ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL');

create index if not exists letters_story_status on public.letters (story, status, created_at desc);
create index if not exists checkins_created on public.checkins (created_at desc);

-- ============ Thiệp Tết: which home a recipient chose ============
-- Stores only a random card id and the chosen story key. No names, no amounts.
create table if not exists public.lixi (
  id text primary key check (id ~ '^[a-z0-9]{6,12}$'),
  story text not null check (story ~ '^[fos]-[a-z0-9-]{2,90}$'),
  chosen_at timestamptz not null default now()
);
alter table public.lixi enable row level security;
drop policy if exists "anyone can record a choice once" on public.lixi;
create policy "anyone can record a choice once" on public.lixi for insert to anon with check (true);
drop policy if exists "anyone can read a choice by id" on public.lixi;
create policy "anyone can read a choice by id" on public.lixi for select to anon using (true);
drop policy if exists "admin can delete" on public.lixi;
create policy "admin can delete" on public.lixi for delete to authenticated using (auth.jwt()->>'email' = 'YOUR_ADMIN_EMAIL');

-- ============ Thiệp Tết: optional email when the recipient chooses ============
-- The browser can only add a row; nobody can read it from the site. The function
-- lixi-notify reads it with the secret key, sends one email, then deletes the row.
create table if not exists public.lixi_notify (
  id text primary key check (id ~ '^[a-z0-9]{6,12}$'),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 120),
  to_name text check (length(to_name) <= 28),
  fr_name text check (length(fr_name) <= 28),
  w int default 0, d int default 0, l text default 'vi',
  a bigint default 0 check (a >= 0 and a <= 1000000000),
  created_at timestamptz not null default now()
);
alter table public.lixi_notify enable row level security;
drop policy if exists "anyone can ask to be emailed" on public.lixi_notify;
create policy "anyone can ask to be emailed" on public.lixi_notify for insert to anon with check (true);
-- no select/update/delete policy for anon: emails stay private

-- ============ Access for the website (safe to run again) ============
grant usage on schema public to anon, authenticated;
grant select, insert on public.checkins, public.letters, public.lixi to anon, authenticated;
grant insert on public.lixi_notify to anon, authenticated;
grant update, delete on public.letters to authenticated;
grant delete on public.checkins, public.lixi to authenticated;

-- added later (safe to run again)
alter table public.lixi_notify add column if not exists a bigint default 0;

-- Short card links (thuongve.org/t/#abc1234): the card's text, saved so the link stays short.
create table if not exists public.cards (
  id text primary key check (id ~ '^[a-z0-9]{5,16}$'),
  p jsonb not null check (octet_length(p::text) < 4000),
  created_at timestamptz not null default now()
);
alter table public.cards enable row level security;
drop policy if exists "anyone can save a card" on public.cards;
create policy "anyone can save a card" on public.cards for insert with check (true);
grant insert on public.cards to anon, authenticated;
-- Card text is private: read one card by id, or the designs of the latest ones.
-- (Same as supabase/migrations/20261220_cards_private.sql.)
drop policy if exists "anyone can read a card" on public.cards;
revoke select on public.cards from anon, authenticated;

create or replace function public.get_card(k text)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select c.p from public.cards c where c.id = k and k ~ '^[a-z0-9]{5,16}$';
$$;

create or replace function public.recent_cards()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'n', (select count(*) from public.cards),
    'rows', coalesce((
      select jsonb_agg(r) from (
        select c.p->>'e' as e, c.p->>'d' as d, c.p->>'id' as i, c.created_at as c
        from public.cards c order by c.created_at desc limit 14
      ) r), '[]'::jsonb)
  );
$$;

revoke all on function public.get_card(text), public.recent_cards() from public;
grant execute on function public.get_card(text), public.recent_cards() to anon, authenticated;


-- ============ Weekly letter: sign-up requests (safe to run again) ============
-- The browser can only add a row; nobody can read it from the site. The function
-- "newsletter" adds the address to the Brevo list, then deletes the row. Readers
-- live only in the Brevo list, not here.
create table if not exists public.newsletter_signup (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 120),
  l text not null default 'vi' check (l in ('vi','en')),
  created_at timestamptz not null default now()
);
alter table public.newsletter_signup enable row level security;
drop policy if exists "anyone can ask to subscribe" on public.newsletter_signup;
create policy "anyone can ask to subscribe" on public.newsletter_signup for insert to anon with check (true);
grant insert on public.newsletter_signup to anon, authenticated;

-- ---------- weekly letter: which episodes were already sent ----------
-- Only the weekly-letter function (service key) reads or writes this table.
create table if not exists public.letter_log (
  ep int primary key,
  campaign bigint,
  sent_at timestamptz not null default now()
);
alter table public.letter_log enable row level security;
