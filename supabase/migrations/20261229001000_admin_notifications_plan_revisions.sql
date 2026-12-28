-- Staff notification center, login-failure events, and plan revision history.
-- Idempotent for migrate.mjs re-runs.

CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_key text NOT NULL,
  category text NOT NULL DEFAULT 'system',
  type text NOT NULL DEFAULT 'system',
  title text NOT NULL,
  message text NOT NULL DEFAULT '',
  severity text NOT NULL DEFAULT 'info',
  href text,
  read boolean NOT NULL DEFAULT false,
  dismissed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  UNIQUE (user_id, event_key)
);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_user_created
  ON public.admin_notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_user_unread
  ON public.admin_notifications (user_id) WHERE read = false AND dismissed = false;

ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_notifications_select_own" ON public.admin_notifications;
CREATE POLICY "admin_notifications_select_own" ON public.admin_notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "admin_notifications_update_own" ON public.admin_notifications;
CREATE POLICY "admin_notifications_update_own" ON public.admin_notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.staff_login_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  success boolean NOT NULL DEFAULT false,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_staff_login_events_created
  ON public.staff_login_events (created_at DESC);

ALTER TABLE public.staff_login_events ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.hosting_plan_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id text NOT NULL,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  actor_email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hosting_plan_revisions_plan
  ON public.hosting_plan_revisions (plan_id, created_at DESC);

ALTER TABLE public.hosting_plan_revisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hosting_plan_revisions_admin_select" ON public.hosting_plan_revisions;
CREATE POLICY "hosting_plan_revisions_admin_select" ON public.hosting_plan_revisions
  FOR SELECT TO authenticated
  USING (public.is_admin_user(auth.uid()));
