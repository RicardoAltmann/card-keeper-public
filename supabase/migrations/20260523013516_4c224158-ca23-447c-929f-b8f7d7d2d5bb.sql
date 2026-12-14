-- Force the view to always run with the queryer's privileges (respects RLS)
create or replace view cards_valued with (security_invoker = on) as
select
  c.*,
  sc.image_url,
  case c.foil
    when 'foil'   then coalesce((sc.data->>'usd_foil')::numeric, (sc.data->>'usd')::numeric)
    when 'etched' then coalesce((sc.data->>'usd_etched')::numeric, (sc.data->>'usd_foil')::numeric, (sc.data->>'usd')::numeric)
    else (sc.data->>'usd')::numeric
  end as market_price_usd,
  (case c.foil
    when 'foil'   then coalesce((sc.data->>'usd_foil')::numeric, (sc.data->>'usd')::numeric)
    when 'etched' then coalesce((sc.data->>'usd_etched')::numeric, (sc.data->>'usd_foil')::numeric, (sc.data->>'usd')::numeric)
    else (sc.data->>'usd')::numeric
  end * c.quantity) as market_value_usd,
  sc.fetched_at as price_updated_at
from cards c
left join scryfall_cache sc on sc.scryfall_id = c.scryfall_id::text;

-- Pin search_path to prevent privilege escalation via path manipulation
create or replace function collection_totals(p_user_id uuid, p_collection_id uuid default null)
returns table (
  card_count          bigint,
  unique_cards        bigint,
  market_value_usd    numeric,
  cards_without_price bigint,
  last_card_added_at  timestamptz,
  oldest_price_at     timestamptz
)
language sql stable security invoker
set search_path = public
as $$
  select
    coalesce(sum(quantity), 0)::bigint   as card_count,
    count(*)                              as unique_cards,
    coalesce(sum(market_value_usd), 0)     as market_value_usd,
    count(*) filter (where market_price_usd is null)
                                          as cards_without_price,
    max(added_at)                         as last_card_added_at,
    min(price_updated_at)                 as oldest_price_at
  from cards_valued
  where user_id = p_user_id
    and (p_collection_id is null or collection_id = p_collection_id);
$$;