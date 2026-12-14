create or replace function public.daily_activity()
returns table(day date, unique_added bigint, cards_added bigint)
language sql
stable
set search_path to 'public'
as $$
  select
    date_trunc('day', added_at)::date as day,
    count(*) as unique_added,
    sum(quantity) as cards_added
  from public.cards
  where user_id = auth.uid()
    and added_at >= (now() - interval '90 days')
  group by 1
  order by 1 desc;
$$;