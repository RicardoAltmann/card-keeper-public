
CREATE TABLE public.sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name text NOT NULL,
  status text NOT NULL DEFAULT 'running',
  result jsonb,
  error text,
  triggered_by uuid,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE INDEX sync_runs_started_at_idx ON public.sync_runs (started_at DESC);

ALTER TABLE public.sync_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sync_runs read auth"
  ON public.sync_runs FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "sync_runs insert own"
  ON public.sync_runs FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = triggered_by);

CREATE POLICY "sync_runs update own"
  ON public.sync_runs FOR UPDATE
  TO authenticated USING (auth.uid() = triggered_by);
