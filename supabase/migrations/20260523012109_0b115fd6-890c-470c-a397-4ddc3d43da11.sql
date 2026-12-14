
ALTER TABLE public.cards ALTER COLUMN foil DROP DEFAULT;
ALTER TABLE public.cards
  ALTER COLUMN foil TYPE text
  USING (CASE WHEN foil THEN 'foil' ELSE 'normal' END);
ALTER TABLE public.cards ALTER COLUMN foil SET DEFAULT 'normal';
ALTER TABLE public.cards ALTER COLUMN foil SET NOT NULL;

ALTER TABLE public.cards ALTER COLUMN condition DROP DEFAULT;
ALTER TABLE public.cards
  ALTER COLUMN condition TYPE text
  USING (
    CASE condition::text
      WHEN 'NM' THEN 'near_mint'
      WHEN 'LP' THEN 'lightly_played'
      WHEN 'MP' THEN 'moderately_played'
      WHEN 'HP' THEN 'heavily_played'
      WHEN 'DMG' THEN 'damaged'
      ELSE 'near_mint'
    END
  );
ALTER TABLE public.cards ALTER COLUMN condition SET DEFAULT 'near_mint';
ALTER TABLE public.cards ALTER COLUMN condition SET NOT NULL;

DROP TYPE IF EXISTS public.card_condition;

ALTER TABLE public.cards ADD COLUMN IF NOT EXISTS manabox_id text;
ALTER TABLE public.cards ADD COLUMN IF NOT EXISTS misprint boolean NOT NULL DEFAULT false;
ALTER TABLE public.cards ADD COLUMN IF NOT EXISTS altered boolean NOT NULL DEFAULT false;
ALTER TABLE public.cards ADD COLUMN IF NOT EXISTS purchase_price numeric;
ALTER TABLE public.cards ADD COLUMN IF NOT EXISTS purchase_price_currency text;
