-- Notifications bus, preferences, offers, renewal reminder idempotency
-- Idempotent for migrate.mjs re-runs.

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'system',
  title text NOT NULL,
  message text NOT NULL DEFAULT '',
  severity text NOT NULL DEFAULT 'info',
  read boolean NOT NULL DEFAULT false,
  href text,
  related_type text,
  related_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id) WHERE read = false;

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email_enabled boolean NOT NULL DEFAULT true,
  sms_enabled boolean NOT NULL DEFAULT false,
  push_enabled boolean NOT NULL DEFAULT false,
  offers_enabled boolean NOT NULL DEFAULT true,
  renewal_reminders_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  href text,
  audience text NOT NULL DEFAULT 'all_customers',
  active boolean NOT NULL DEFAULT true,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.offer_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id uuid NOT NULL REFERENCES public.platform_offers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  notification_id uuid REFERENCES public.notifications(id) ON DELETE SET NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (offer_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.renewal_reminder_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reminder_day integer NOT NULL,
  notification_id uuid REFERENCES public.notifications(id) ON DELETE SET NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (service_id, reminder_day)
);

CREATE INDEX IF NOT EXISTS idx_renewal_reminder_service
  ON public.renewal_reminder_log (service_id);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renewal_reminder_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_service_all" ON public.notifications;
CREATE POLICY "notifications_service_all" ON public.notifications
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "notif_prefs_select_own" ON public.notification_preferences;
CREATE POLICY "notif_prefs_select_own" ON public.notification_preferences
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notif_prefs_upsert_own" ON public.notification_preferences;
CREATE POLICY "notif_prefs_upsert_own" ON public.notification_preferences
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "notif_prefs_service_all" ON public.notification_preferences;
CREATE POLICY "notif_prefs_service_all" ON public.notification_preferences
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "platform_offers_select_active" ON public.platform_offers;
CREATE POLICY "platform_offers_select_active" ON public.platform_offers
  FOR SELECT TO authenticated
  USING (active = true AND starts_at <= now() AND (ends_at IS NULL OR ends_at >= now()));

DROP POLICY IF EXISTS "platform_offers_service_all" ON public.platform_offers;
CREATE POLICY "platform_offers_service_all" ON public.platform_offers
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "offer_deliveries_select_own" ON public.offer_deliveries;
CREATE POLICY "offer_deliveries_select_own" ON public.offer_deliveries
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "offer_deliveries_service_all" ON public.offer_deliveries;
CREATE POLICY "offer_deliveries_service_all" ON public.offer_deliveries
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "renewal_reminder_select_own" ON public.renewal_reminder_log;
CREATE POLICY "renewal_reminder_select_own" ON public.renewal_reminder_log
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "renewal_reminder_service_all" ON public.renewal_reminder_log;
CREATE POLICY "renewal_reminder_service_all" ON public.renewal_reminder_log
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.notification_preferences TO authenticated;
GRANT SELECT ON public.platform_offers TO authenticated;
GRANT SELECT ON public.offer_deliveries TO authenticated;
GRANT SELECT ON public.renewal_reminder_log TO authenticated;

GRANT ALL ON public.notifications TO service_role;
GRANT ALL ON public.notification_preferences TO service_role;
GRANT ALL ON public.platform_offers TO service_role;
GRANT ALL ON public.offer_deliveries TO service_role;
GRANT ALL ON public.renewal_reminder_log TO service_role;
