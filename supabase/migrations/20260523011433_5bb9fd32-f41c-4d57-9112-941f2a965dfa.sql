
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

COMMENT ON POLICY "cache write auth" ON public.scryfall_cache IS
  'Intentional: scryfall_cache is shared reference data; any authenticated user may populate it.';
COMMENT ON POLICY "cache update auth" ON public.scryfall_cache IS
  'Intentional: shared reference data, signed-in users may refresh cache rows.';
