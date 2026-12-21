-- Thương Về · keep Tết card text private (safe to run again)
--
-- Before: anyone with the public key could list every row of public.cards, including
-- the names and messages people wrote. After: the site can only
--   * read one card when it already knows the card's random id (get_card), and
--   * read the design and total of the latest cards for the live ticker (recent_cards).
-- Saving a card (insert) is unchanged.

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
