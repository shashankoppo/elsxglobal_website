-- Operational controls edited from the admin panel.
-- Empty fields fall back to Coolify env. Secrets are not readable by anon.

CREATE TABLE IF NOT EXISTS public.platform_controls (
  id int PRIMARY KEY DEFAULT 1,
  smtp_host text,
  smtp_port int,
  smtp_user text,
  smtp_pass text,
  smtp_from text,
  smtp_sender_name text,
  guacamole_public_url text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_controls_single_row CHECK (id = 1)
);

INSERT INTO public.platform_controls (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_controls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "platform_controls_service" ON public.platform_controls;
CREATE POLICY "platform_controls_service" ON public.platform_controls
  FOR ALL TO service_role USING (true) WITH CHECK (true);

GRANT ALL ON TABLE public.platform_controls TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
