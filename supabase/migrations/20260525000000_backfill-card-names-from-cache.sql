-- Backfill card names from scryfall_cache for rows that have empty name
UPDATE cards c
SET
  name = COALESCE(sc.data->>'name', ''),
  set_name = COALESCE(sc.data->>'set_name', c.set_name),
  rarity = COALESCE(sc.data->>'rarity', c.rarity, 'common')
FROM scryfall_cache sc
WHERE c.scryfall_id::text = sc.scryfall_id
  AND (c.name = '' OR c.name IS NULL);
