
-- Mapping Scryfall <-> MTGJSON
CREATE TABLE IF NOT EXISTS public.card_identifiers (
  scryfall_id uuid PRIMARY KEY,
  mtgjson_uuid text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS card_identifiers_mtgjson_idx ON public.card_identifiers (mtgjson_uuid);

ALTER TABLE public.card_identifiers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "identifiers read auth" ON public.card_identifiers FOR SELECT TO authenticated USING (true);

-- Daily prices per (mtgjson_uuid, source, finish)
CREATE TABLE IF NOT EXISTS public.card_prices (
  mtgjson_uuid text NOT NULL,
  source text NOT NULL,
  finish text NOT NULL,
  price numeric,
  currency text NOT NULL DEFAULT 'USD',
  price_date date,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (mtgjson_uuid, source, finish)
);
CREATE INDEX IF NOT EXISTS card_prices_uuid_idx ON public.card_prices (mtgjson_uuid);

ALTER TABLE public.card_prices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "prices read auth" ON public.card_prices FOR SELECT TO authenticated USING (true);

-- User preferred price source
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS preferred_price_source text NOT NULL DEFAULT 'cardkingdom';

-- Rebuild cards_valued view to expose all sources with scryfall fallback
DROP VIEW IF EXISTS public.cards_valued;
CREATE VIEW public.cards_valued AS
SELECT
  c.id, c.user_id, c.collection_id, c.scryfall_id, c.set_code, c.collector_number,
  c.quantity, c.foil, c.condition, c.language, c.added_at, c.manabox_id, c.misprint,
  c.altered, c.name, c.set_name, c.rarity, c.updated_at,
  sc.image_url,
  ck.price AS price_ck_usd,
  tc.price AS price_tcg_usd,
  cm.price AS price_cm_eur,
  CASE c.foil
    WHEN 'foil' THEN COALESCE((sc.data->'prices'->>'usd_foil')::numeric, (sc.data->'prices'->>'usd')::numeric)
    WHEN 'etched' THEN COALESCE((sc.data->'prices'->>'usd_etched')::numeric, (sc.data->'prices'->>'usd_foil')::numeric, (sc.data->'prices'->>'usd')::numeric)
    ELSE (sc.data->'prices'->>'usd')::numeric
  END AS price_scryfall_usd,
  GREATEST(sc.fetched_at, ck.updated_at, tc.updated_at, cm.updated_at) AS price_updated_at
FROM public.cards c
LEFT JOIN public.scryfall_cache sc ON sc.scryfall_id = c.scryfall_id::text
LEFT JOIN public.card_identifiers ci ON ci.scryfall_id = c.scryfall_id
LEFT JOIN public.card_prices ck
  ON ck.mtgjson_uuid = ci.mtgjson_uuid AND ck.source = 'cardkingdom'
  AND ck.finish = CASE c.foil WHEN 'foil' THEN 'foil' WHEN 'etched' THEN 'etched' ELSE 'normal' END
LEFT JOIN public.card_prices tc
  ON tc.mtgjson_uuid = ci.mtgjson_uuid AND tc.source = 'tcgplayer'
  AND tc.finish = CASE c.foil WHEN 'foil' THEN 'foil' WHEN 'etched' THEN 'etched' ELSE 'normal' END
LEFT JOIN public.card_prices cm
  ON cm.mtgjson_uuid = ci.mtgjson_uuid AND cm.source = 'cardmarket'
  AND cm.finish = CASE c.foil WHEN 'foil' THEN 'foil' WHEN 'etched' THEN 'etched' ELSE 'normal' END;

-- Updated totals function with source preference
DROP FUNCTION IF EXISTS public.collection_totals(uuid, uuid);
DROP FUNCTION IF EXISTS public.collection_totals(uuid, uuid, text);
CREATE FUNCTION public.collection_totals(
  p_user_id uuid,
  p_collection_id uuid DEFAULT NULL,
  p_source text DEFAULT 'cardkingdom'
)
RETURNS TABLE(
  card_count bigint,
  unique_cards bigint,
  market_value_usd numeric,
  cards_without_price bigint,
  last_card_added_at timestamptz,
  oldest_price_at timestamptz,
  source_used text
)
LANGUAGE sql STABLE SET search_path TO 'public'
AS $$
  WITH valued AS (
    SELECT
      cv.*,
      CASE p_source
        WHEN 'tcgplayer' THEN COALESCE(cv.price_tcg_usd, cv.price_ck_usd, cv.price_scryfall_usd)
        WHEN 'cardmarket' THEN cv.price_cm_eur
        ELSE COALESCE(cv.price_ck_usd, cv.price_tcg_usd, cv.price_scryfall_usd)
      END AS unit_price
    FROM cards_valued cv
    WHERE cv.user_id = p_user_id
      AND (p_collection_id IS NULL OR cv.collection_id = p_collection_id)
  )
  SELECT
    COALESCE(SUM(quantity), 0)::bigint AS card_count,
    COUNT(*)::bigint AS unique_cards,
    COALESCE(SUM(unit_price * quantity), 0)::numeric AS market_value_usd,
    COUNT(*) FILTER (WHERE unit_price IS NULL)::bigint AS cards_without_price,
    MAX(added_at) AS last_card_added_at,
    MIN(price_updated_at) AS oldest_price_at,
    p_source AS source_used
  FROM valued;
$$;
