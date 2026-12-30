-- Customer-visible send logs and stored API key scopes.
-- Idempotent. Never writes confirmed_at.

ALTER TABLE public.api_keys
  ADD COLUMN IF NOT EXISTS scopes TEXT[] DEFAULT ARRAY['dns:read','storage:read'];

ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.mail_outbox ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mail_outbox_owner_select" ON public.mail_outbox;
CREATE POLICY "mail_outbox_owner_select" ON public.mail_outbox
  FOR SELECT TO authenticated
  USING (
    lower(recipient) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

GRANT SELECT ON TABLE public.mail_outbox TO authenticated;

ALTER TABLE public.email_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "email_log_owner_recipient_select" ON public.email_log;
CREATE POLICY "email_log_owner_recipient_select" ON public.email_log
  FOR SELECT TO authenticated
  USING (
    lower(recipient) = lower(coalesce(auth.jwt() ->> 'email', ''))
    OR related_id IN (SELECT id FROM public.hosting_orders WHERE user_id = auth.uid())
  );

GRANT SELECT ON TABLE public.email_log TO authenticated;

NOTIFY pgrst, 'reload schema';
