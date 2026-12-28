-- Odoo-style automated actions. Idempotent for migrate.mjs re-runs.

CREATE TABLE IF NOT EXISTS public.automation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  trigger_event text NOT NULL,
  condition jsonb NOT NULL DEFAULT '{}'::jsonb,
  action_type text NOT NULL,
  action_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_automation_rules_trigger
  ON public.automation_rules (trigger_event, enabled);

CREATE TABLE IF NOT EXISTS public.automation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id uuid REFERENCES public.automation_rules(id) ON DELETE SET NULL,
  trigger_event text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  detail text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "automation_rules_admin_select" ON public.automation_rules;
CREATE POLICY "automation_rules_admin_select" ON public.automation_rules
  FOR SELECT TO authenticated
  USING (public.is_admin_user(auth.uid()));

DROP POLICY IF EXISTS "automation_runs_admin_select" ON public.automation_runs;
CREATE POLICY "automation_runs_admin_select" ON public.automation_runs
  FOR SELECT TO authenticated
  USING (public.is_admin_user(auth.uid()));
