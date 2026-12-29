-- Domain console: registrar sync runs, staff controls, reusable templates, and API idempotency.

CREATE TABLE IF NOT EXISTS public.domain_sync_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.domain_sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trigger text NOT NULL DEFAULT 'cron',
  status text NOT NULL DEFAULT 'running',
  checked integer NOT NULL DEFAULT 0,
  changed integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS domain_sync_runs_started_idx ON public.domain_sync_runs (started_at DESC);

CREATE TABLE IF NOT EXISTS public.domain_staff_controls (
  service_id uuid PRIMARY KEY,
  frozen boolean NOT NULL DEFAULT false,
  freeze_reason text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.domain_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('dns', 'nameservers')),
  name text NOT NULL,
  body jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS domain_templates_user_name_uidx ON public.domain_templates (user_id, kind, name);

CREATE TABLE IF NOT EXISTS public.domain_api_idempotency (
  user_id uuid NOT NULL,
  idem_key text NOT NULL,
  request_hash text NOT NULL,
  status integer,
  response jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, idem_key)
);
CREATE INDEX IF NOT EXISTS domain_api_idempotency_created_idx ON public.domain_api_idempotency (created_at);

CREATE INDEX IF NOT EXISTS domain_operations_created_idx ON public.domain_operations (created_at DESC);
CREATE INDEX IF NOT EXISTS domain_operations_user_created_idx ON public.domain_operations (user_id, created_at DESC);

ALTER TABLE public.domain_sync_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_staff_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_api_idempotency ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "domain_sync_settings_service_role" ON public.domain_sync_settings;
CREATE POLICY "domain_sync_settings_service_role" ON public.domain_sync_settings FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "domain_sync_runs_service_role" ON public.domain_sync_runs;
CREATE POLICY "domain_sync_runs_service_role" ON public.domain_sync_runs FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "domain_staff_controls_service_role" ON public.domain_staff_controls;
CREATE POLICY "domain_staff_controls_service_role" ON public.domain_staff_controls FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "domain_templates_service_role" ON public.domain_templates;
CREATE POLICY "domain_templates_service_role" ON public.domain_templates FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "domain_api_idempotency_service_role" ON public.domain_api_idempotency;
CREATE POLICY "domain_api_idempotency_service_role" ON public.domain_api_idempotency FOR ALL TO service_role USING (true) WITH CHECK (true);

GRANT ALL ON TABLE public.domain_sync_settings, public.domain_sync_runs, public.domain_staff_controls,
  public.domain_templates, public.domain_api_idempotency TO postgres, service_role;

NOTIFY pgrst, 'reload schema';
