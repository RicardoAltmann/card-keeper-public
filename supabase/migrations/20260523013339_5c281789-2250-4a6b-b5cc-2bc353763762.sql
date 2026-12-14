-- Drop columns not in canonical schema
ALTER TABLE public.cards
  DROP COLUMN IF EXISTS purchase_price,
  DROP COLUMN IF EXISTS purchase_price_currency,
  DROP COLUMN IF EXISTS purchase_date;

-- Replace user_id index with composite (user_id, added_at desc)
DROP INDEX IF EXISTS cards_user_id_idx;
CREATE INDEX IF NOT EXISTS cards_user_id_added_at_idx
  ON public.cards (user_id, added_at DESC);

-- Ensure updated_at trigger exists
DROP TRIGGER IF EXISTS cards_touch ON public.cards;
CREATE TRIGGER cards_touch
  BEFORE UPDATE ON public.cards
  FOR EACH ROW
  EXECUTE FUNCTION public.update_cards_updated_at();