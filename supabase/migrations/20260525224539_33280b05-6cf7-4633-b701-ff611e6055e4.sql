UPDATE public.cards c
SET
  name = COALESCE(NULLIF(c.name, ''), sc.data->>'name'),
  set_name = COALESCE(c.set_name, sc.data->>'set_name'),
  rarity = COALESCE(NULLIF(c.rarity, ''), sc.data->>'rarity', 'common')
FROM public.scryfall_cache sc
WHERE sc.scryfall_id = c.scryfall_id::text
  AND (
    c.name IS NULL OR c.name = ''
    OR c.set_name IS NULL
    OR c.rarity IS NULL OR c.rarity = ''
  );