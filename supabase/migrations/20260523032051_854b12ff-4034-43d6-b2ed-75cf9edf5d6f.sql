-- 1. scryfall_cache: drop permissive write/update policies (writes now via service-role server fn)
DROP POLICY IF EXISTS "cache write auth" ON public.scryfall_cache;
DROP POLICY IF EXISTS "cache update auth" ON public.scryfall_cache;

-- 2. sync_runs: restrict SELECT to the user who triggered the run
DROP POLICY IF EXISTS "sync_runs read auth" ON public.sync_runs;
CREATE POLICY "sync_runs read own"
ON public.sync_runs
FOR SELECT
TO authenticated
USING (auth.uid() = triggered_by);

-- 3. cards_valued view: recreate with security_invoker so RLS applies as querying user
ALTER VIEW public.cards_valued SET (security_invoker = true);
