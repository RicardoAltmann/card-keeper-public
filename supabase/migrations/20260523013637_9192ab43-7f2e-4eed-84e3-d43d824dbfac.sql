
create or replace function public.daily_activity()
returns table(
  day date,
  unique_added bigint,
  cards_added bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    date_trunc('day', added_at)::date as day,
    count(*) as unique_added,
    sum(quantity) as cards_added
  from public.cards
  where user_id = auth.uid()
  group by 1
  order by 1 desc
  limit 30;
$$;
