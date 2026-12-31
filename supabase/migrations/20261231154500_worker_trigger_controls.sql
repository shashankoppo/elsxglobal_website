-- Additive worker trigger controls: enable/disable, last fire outcome, HTTP type.
-- Existing rows stay readable. Cron still fires on this control plane.

ALTER TABLE public.cloud_worker_triggers
  ADD COLUMN IF NOT EXISTS enabled BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.cloud_worker_triggers
  ADD COLUMN IF NOT EXISTS last_status_code INTEGER;

ALTER TABLE public.cloud_worker_triggers
  ADD COLUMN IF NOT EXISTS last_error TEXT;

ALTER TABLE public.cloud_worker_triggers
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.cloud_worker_triggers
  DROP CONSTRAINT IF EXISTS cloud_worker_triggers_trigger_type_check;

ALTER TABLE public.cloud_worker_triggers
  ADD CONSTRAINT cloud_worker_triggers_trigger_type_check
  CHECK (trigger_type IN ('cron', 'queue', 'http'));

CREATE INDEX IF NOT EXISTS idx_worker_triggers_cron_enabled
  ON public.cloud_worker_triggers (trigger_type, enabled)
  WHERE trigger_type = 'cron';

CREATE INDEX IF NOT EXISTS idx_worker_triggers_http
  ON public.cloud_worker_triggers (worker_id, trigger_type)
  WHERE trigger_type = 'http';
