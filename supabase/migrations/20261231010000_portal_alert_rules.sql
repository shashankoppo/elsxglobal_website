-- Portal alarm rules. Last fire is written only after a real evaluation.
-- Idempotent for migrate.mjs re-runs. Never write confirmed_at.

CREATE TABLE IF NOT EXISTS public.portal_alert_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  condition_kind text NOT NULL CHECK (condition_kind IN ('metric', 'notification')),
  metric_product text,
  metric_field text CHECK (metric_field IS NULL OR metric_field IN ('amount_paise', 'quantity')),
  metric_window_days integer NOT NULL DEFAULT 30 CHECK (metric_window_days >= 1 AND metric_window_days <= 90),
  notification_type text,
  notification_severity text,
  notification_unread_only boolean NOT NULL DEFAULT false,
  comparator text NOT NULL DEFAULT 'gte' CHECK (comparator IN ('gte', 'gt', 'lte', 'lt', 'eq')),
  threshold numeric NOT NULL,
  channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email')),
  cooldown_seconds integer NOT NULL DEFAULT 3600 CHECK (cooldown_seconds >= 60 AND cooldown_seconds <= 86400),
  last_fired_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_alert_rules_user_created
  ON public.portal_alert_rules (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_portal_alert_rules_user_enabled
  ON public.portal_alert_rules (user_id, enabled);

ALTER TABLE public.portal_alert_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "portal_alert_rules_select_own" ON public.portal_alert_rules;
CREATE POLICY "portal_alert_rules_select_own" ON public.portal_alert_rules
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "portal_alert_rules_insert_own" ON public.portal_alert_rules;
CREATE POLICY "portal_alert_rules_insert_own" ON public.portal_alert_rules
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "portal_alert_rules_update_own" ON public.portal_alert_rules;
CREATE POLICY "portal_alert_rules_update_own" ON public.portal_alert_rules
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "portal_alert_rules_delete_own" ON public.portal_alert_rules;
CREATE POLICY "portal_alert_rules_delete_own" ON public.portal_alert_rules
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "portal_alert_rules_service_all" ON public.portal_alert_rules;
CREATE POLICY "portal_alert_rules_service_all" ON public.portal_alert_rules
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_alert_rules TO authenticated;
GRANT ALL ON public.portal_alert_rules TO service_role;
