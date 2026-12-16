-- Org monthly usage budgets + alert log (idempotent)

CREATE TABLE IF NOT EXISTS public.org_usage_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  monthly_limit_paise integer NOT NULL CHECK (monthly_limit_paise > 0),
  alert_threshold_percent integer NOT NULL DEFAULT 80
    CHECK (alert_threshold_percent >= 1 AND alert_threshold_percent <= 100),
  soft_block boolean NOT NULL DEFAULT false,
  notify_emails text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT org_usage_budgets_org_uidx UNIQUE (org_id)
);

CREATE TABLE IF NOT EXISTS public.org_budget_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  budget_id uuid NOT NULL REFERENCES public.org_usage_budgets(id) ON DELETE CASCADE,
  period_ym text NOT NULL,
  percent_used numeric(8,2) NOT NULL,
  used_paise integer NOT NULL DEFAULT 0,
  limit_paise integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT org_budget_alerts_period_uidx UNIQUE (budget_id, period_ym)
);

CREATE INDEX IF NOT EXISTS org_usage_budgets_active_idx
  ON public.org_usage_budgets (is_active) WHERE is_active = true;

ALTER TABLE public.org_usage_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_budget_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_org_budgets_member" ON public.org_usage_budgets;
CREATE POLICY "select_org_budgets_member" ON public.org_usage_budgets
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.org_id = org_usage_budgets.org_id AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "select_org_budget_alerts_member" ON public.org_budget_alerts;
CREATE POLICY "select_org_budget_alerts_member" ON public.org_budget_alerts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.org_id = org_budget_alerts.org_id AND m.user_id = auth.uid()
    )
  );

GRANT SELECT ON public.org_usage_budgets TO authenticated;
GRANT SELECT ON public.org_budget_alerts TO authenticated;
