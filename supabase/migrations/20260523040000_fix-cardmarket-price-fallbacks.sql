-- Fix: CardMarket prices missing for foil/etched cards and no Scryfall EUR fallback.
--
-- Problems addressed:
-- 1) cards_valued view only matches exact finish — foil cards with only
--    "normal" CardMarket prices got NULL.
-- 2) collection_totals had no fallback for cardmarket (unlike CK/TCG).
-- 3) Scryfall EUR prices were never exposed, so cardmarket had nothing
--    to fall back to.

-- 1. Rebuild the view with finish fallback + Scryfall EUR
DROP VIEW IF EXISTS public.cards_valued;
CREATE VIEW public.cards_valued AS
SELECT
  c.id, c.user_id, c.collection_id, c.scryfall_id, c.set_code, c.collector_number,
  c.quantity, c.foil, c.condition, c.language, c.added_at, c.manabox_id, c.misprint,
  c.altered, c.name, c.set_name, c.rarity, c.updated_at,
  sc.image_url,
  -- Price per source: prefer exact finish, fall back to normal
  COALESCE(ck.price, ck_n.price) AS price_ck_usd,
  COALESCE(tc.price, tc_n.price) AS price_tcg_usd,
  COALESCE(cm.price, cm_n.price) AS price_cm_eur,
  -- Scryfall USD (existing)
  CASE c.foil
    WHEN 'foil' THEN COALESCE((sc.data->'prices'->>'usd_foil')::numeric, (sc.data->'prices'->>'usd')::numeric)
    WHEN 'etched' THEN COALESCE((sc.data->'prices'->>'usd_etched')::numeric, (sc.data->'prices'->>'usd_foil')::numeric, (sc.data->'prices'->>'usd')::numeric)
    ELSE (sc.data->'prices'->>'usd')::numeric
  END AS price_scryfall_usd,
  -- Scryfall EUR (new — fallback for cardmarket)
  CASE c.foil
    WHEN 'foil' THEN COALESCE((sc.data->'prices'->>'eur_foil')::numeric, (sc.data->'prices'->>'eur')::numeric)
    WHEN 'etched' THEN COALESCE((sc.data->'prices'->>'eur_foil')::numeric, (sc.data->'prices'->>'eur')::numeric)
    ELSE (sc.data->'prices'->>'eur')::numeric
  END AS price_scryfall_eur,
  GREATEST(sc.fetched_at, ck.updated_at, tc.updated_at, cm.updated_at) AS price_updated_at
FROM public.cards c
LEFT JOIN public.scryfall_cache sc ON sc.scryfall_id = c.scryfall_id::text
LEFT JOIN public.card_identifiers ci ON ci.scryfall_id = c.scryfall_id
-- Card Kingdom: exact finish
LEFT JOIN public.card_prices ck
  ON ck.mtgjson_uuid = ci.mtgjson_uuid AND ck.source = 'cardkingdom'
  AND ck.finish = CASE c.foil WHEN 'foil' THEN 'foil' WHEN 'etched' THEN 'etched' ELSE 'normal' END
-- Card Kingdom: normal fallback (only for foil/etched cards)
LEFT JOIN public.card_prices ck_n
  ON ck_n.mtgjson_uuid = ci.mtgjson_uuid AND ck_n.source = 'cardkingdom'
  AND ck_n.finish = 'normal' AND c.foil <> 'normal'
-- TCGPlayer: exact finish
LEFT JOIN public.card_prices tc
  ON tc.mtgjson_uuid = ci.mtgjson_uuid AND tc.source = 'tcgplayer'
  AND tc.finish = CASE c.foil WHEN 'foil' THEN 'foil' WHEN 'etched' THEN 'etched' ELSE 'normal' END
-- TCGPlayer: normal fallback
LEFT JOIN public.card_prices tc_n
  ON tc_n.mtgjson_uuid = ci.mtgjson_uuid AND tc_n.source = 'tcgplayer'
  AND tc_n.finish = 'normal' AND c.foil <> 'normal'
-- Cardmarket: exact finish
LEFT JOIN public.card_prices cm
  ON cm.mtgjson_uuid = ci.mtgjson_uuid AND cm.source = 'cardmarket'
  AND cm.finish = CASE c.foil WHEN 'foil' THEN 'foil' WHEN 'etched' THEN 'etched' ELSE 'normal' END
-- Cardmarket: normal fallback
LEFT JOIN public.card_prices cm_n
  ON cm_n.mtgjson_uuid = ci.mtgjson_uuid AND cm_n.source = 'cardmarket'
  AND cm_n.finish = 'normal' AND c.foil <> 'normal';

ALTER VIEW public.cards_valued SET (security_invoker = true);

-- 2. Rebuild collection_totals with cardmarket fallback to Scryfall EUR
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
        WHEN 'cardmarket' THEN COALESCE(cv.price_cm_eur, cv.price_scryfall_eur)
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
