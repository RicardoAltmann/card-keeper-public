CREATE OR REPLACE VIEW public.cards_valued AS
SELECT c.id, c.user_id, c.collection_id, c.scryfall_id, c.set_code, c.collector_number,
       c.quantity, c.foil, c.condition, c.language, c.added_at, c.manabox_id, c.misprint,
       c.altered, c.name, c.set_name, c.rarity, c.updated_at,
       sc.image_url,
       CASE c.foil
         WHEN 'foil' THEN COALESCE((sc.data->'prices'->>'usd_foil')::numeric, (sc.data->'prices'->>'usd')::numeric)
         WHEN 'etched' THEN COALESCE((sc.data->'prices'->>'usd_etched')::numeric, (sc.data->'prices'->>'usd_foil')::numeric, (sc.data->'prices'->>'usd')::numeric)
         ELSE (sc.data->'prices'->>'usd')::numeric
       END AS market_price_usd,
       CASE c.foil
         WHEN 'foil' THEN COALESCE((sc.data->'prices'->>'usd_foil')::numeric, (sc.data->'prices'->>'usd')::numeric)
         WHEN 'etched' THEN COALESCE((sc.data->'prices'->>'usd_etched')::numeric, (sc.data->'prices'->>'usd_foil')::numeric, (sc.data->'prices'->>'usd')::numeric)
         ELSE (sc.data->'prices'->>'usd')::numeric
       END * c.quantity::numeric AS market_value_usd,
       sc.fetched_at AS price_updated_at
FROM cards c
LEFT JOIN scryfall_cache sc ON sc.scryfall_id = c.scryfall_id::text;