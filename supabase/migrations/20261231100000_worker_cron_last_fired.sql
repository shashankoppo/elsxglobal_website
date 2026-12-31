-- Additive: record last cron fire without changing existing trigger rows' meaning.
ALTER TABLE public.cloud_worker_triggers
  ADD COLUMN IF NOT EXISTS last_fired_at TIMESTAMPTZ;
