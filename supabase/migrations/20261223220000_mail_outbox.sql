-- Durable transactional mail outbox, suppression list, and retry schedule.

CREATE TABLE IF NOT EXISTS public.mail_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL,
  recipient text NOT NULL,
  subject text NOT NULL,
  html text,
  text_body text,
  template text,
  related_id text,
  related_type text,
  status text NOT NULL DEFAULT 'queued',
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 8,
  next_attempt_at timestamptz DEFAULT now(),
  last_error text,
  provider text,
  provider_message_id text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS mail_outbox_idempotency_uidx
  ON public.mail_outbox (idempotency_key);

CREATE INDEX IF NOT EXISTS mail_outbox_drain_idx
  ON public.mail_outbox (status, next_attempt_at);

CREATE INDEX IF NOT EXISTS mail_outbox_recipient_idx
  ON public.mail_outbox (recipient, created_at DESC);

ALTER TABLE public.mail_outbox ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mail_outbox_service_all ON public.mail_outbox;
CREATE POLICY mail_outbox_service_all ON public.mail_outbox
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS mail_outbox_authenticated_deny ON public.mail_outbox;
CREATE POLICY mail_outbox_authenticated_deny ON public.mail_outbox
  FOR ALL TO authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS mail_outbox_anon_deny ON public.mail_outbox;
CREATE POLICY mail_outbox_anon_deny ON public.mail_outbox
  FOR ALL TO anon
  USING (false)
  WITH CHECK (false);

GRANT ALL ON TABLE public.mail_outbox TO postgres, service_role;

CREATE TABLE IF NOT EXISTS public.mail_suppressions (
  email text PRIMARY KEY,
  reason text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.mail_suppressions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mail_suppressions_service_all ON public.mail_suppressions;
CREATE POLICY mail_suppressions_service_all ON public.mail_suppressions
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS mail_suppressions_authenticated_deny ON public.mail_suppressions;
CREATE POLICY mail_suppressions_authenticated_deny ON public.mail_suppressions
  FOR ALL TO authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS mail_suppressions_anon_deny ON public.mail_suppressions;
CREATE POLICY mail_suppressions_anon_deny ON public.mail_suppressions
  FOR ALL TO anon
  USING (false)
  WITH CHECK (false);

GRANT ALL ON TABLE public.mail_suppressions TO postgres, service_role;
