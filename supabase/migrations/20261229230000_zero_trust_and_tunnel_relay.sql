-- Zero Trust application access and the private tunnel relay.
-- Writes go through server routes so policy input is validated.

ALTER TABLE public.cloud_tunnels
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS routes JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS paused BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS access_app_id UUID,
  ADD COLUMN IF NOT EXISTS client_hash TEXT,
  ADD COLUMN IF NOT EXISTS client_prefix TEXT,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS connector_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS bytes_in BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bytes_out BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS connections BIGINT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.zt_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  team_name TEXT NOT NULL DEFAULT '',
  session_minutes INTEGER NOT NULL DEFAULT 480,
  log_retention_days INTEGER NOT NULL DEFAULT 30,
  allow_email_otp BOOLEAN NOT NULL DEFAULT true,
  allow_portal_login BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zt_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  emails JSONB NOT NULL DEFAULT '[]'::jsonb,
  domains JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zt_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  decision TEXT NOT NULL DEFAULT 'allow' CHECK (decision IN ('allow', 'deny', 'bypass', 'service')),
  rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zt_apps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'web' CHECK (kind IN ('web', 'api', 'ssh', 'tcp')),
  public_url TEXT NOT NULL DEFAULT '',
  origin_url TEXT NOT NULL DEFAULT '',
  path_prefix TEXT NOT NULL DEFAULT '/',
  policy_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  session_minutes INTEGER NOT NULL DEFAULT 480,
  enabled BOOLEAN NOT NULL DEFAULT true,
  launcher BOOLEAN NOT NULL DEFAULT true,
  gateway_hash TEXT,
  gateway_prefix TEXT,
  gateway_seen_at TIMESTAMPTZ,
  gateway_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zt_service_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  client_id TEXT NOT NULL UNIQUE,
  secret_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  revoked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zt_gateway_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  app_id UUID REFERENCES public.zt_apps(id) ON DELETE CASCADE,
  priority INTEGER NOT NULL DEFAULT 100,
  match JSONB NOT NULL DEFAULT '{}'::jsonb,
  action TEXT NOT NULL DEFAULT 'block' CHECK (action IN ('block', 'allow', 'rate_limit')),
  limit_per_minute INTEGER NOT NULL DEFAULT 60,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zt_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  app_id UUID NOT NULL REFERENCES public.zt_apps(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  method TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  ip TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zt_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id UUID NOT NULL REFERENCES public.zt_apps(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('otp', 'code')),
  email TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'otp',
  secret_hash TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zt_events (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  app_id UUID,
  tunnel_id UUID,
  kind TEXT NOT NULL,
  outcome TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS zt_groups_user_idx ON public.zt_groups (user_id);
CREATE INDEX IF NOT EXISTS zt_policies_user_idx ON public.zt_policies (user_id);
CREATE INDEX IF NOT EXISTS zt_apps_user_idx ON public.zt_apps (user_id);
CREATE INDEX IF NOT EXISTS zt_apps_gateway_idx ON public.zt_apps (gateway_hash);
CREATE INDEX IF NOT EXISTS zt_service_tokens_user_idx ON public.zt_service_tokens (user_id);
CREATE INDEX IF NOT EXISTS zt_gateway_rules_user_idx ON public.zt_gateway_rules (user_id, priority);
CREATE INDEX IF NOT EXISTS zt_sessions_user_idx ON public.zt_sessions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS zt_challenges_app_idx ON public.zt_challenges (app_id, email);
CREATE INDEX IF NOT EXISTS zt_events_user_idx ON public.zt_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS zt_events_tunnel_idx ON public.zt_events (tunnel_id, created_at DESC);
ALTER TABLE public.zt_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_settings_select" ON public.zt_settings;
CREATE POLICY "zt_settings_select" ON public.zt_settings FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer']));
DROP POLICY IF EXISTS "zt_settings_service_role" ON public.zt_settings;
CREATE POLICY "zt_settings_service_role" ON public.zt_settings FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_settings FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_settings TO postgres, service_role;
ALTER TABLE public.zt_groups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_groups_select" ON public.zt_groups;
CREATE POLICY "zt_groups_select" ON public.zt_groups FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer']));
DROP POLICY IF EXISTS "zt_groups_service_role" ON public.zt_groups;
CREATE POLICY "zt_groups_service_role" ON public.zt_groups FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_groups FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_groups TO postgres, service_role;
ALTER TABLE public.zt_policies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_policies_select" ON public.zt_policies;
CREATE POLICY "zt_policies_select" ON public.zt_policies FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer']));
DROP POLICY IF EXISTS "zt_policies_service_role" ON public.zt_policies;
CREATE POLICY "zt_policies_service_role" ON public.zt_policies FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_policies FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_policies TO postgres, service_role;
ALTER TABLE public.zt_apps ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_apps_select" ON public.zt_apps;
CREATE POLICY "zt_apps_select" ON public.zt_apps FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer']));
DROP POLICY IF EXISTS "zt_apps_service_role" ON public.zt_apps;
CREATE POLICY "zt_apps_service_role" ON public.zt_apps FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_apps FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_apps TO postgres, service_role;
ALTER TABLE public.zt_service_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_service_tokens_select" ON public.zt_service_tokens;
CREATE POLICY "zt_service_tokens_select" ON public.zt_service_tokens FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer']));
DROP POLICY IF EXISTS "zt_service_tokens_service_role" ON public.zt_service_tokens;
CREATE POLICY "zt_service_tokens_service_role" ON public.zt_service_tokens FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_service_tokens FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_service_tokens TO postgres, service_role;
ALTER TABLE public.zt_gateway_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_gateway_rules_select" ON public.zt_gateway_rules;
CREATE POLICY "zt_gateway_rules_select" ON public.zt_gateway_rules FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer']));
DROP POLICY IF EXISTS "zt_gateway_rules_service_role" ON public.zt_gateway_rules;
CREATE POLICY "zt_gateway_rules_service_role" ON public.zt_gateway_rules FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_gateway_rules FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_gateway_rules TO postgres, service_role;
ALTER TABLE public.zt_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_sessions_select" ON public.zt_sessions;
CREATE POLICY "zt_sessions_select" ON public.zt_sessions FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer']));
DROP POLICY IF EXISTS "zt_sessions_service_role" ON public.zt_sessions;
CREATE POLICY "zt_sessions_service_role" ON public.zt_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_sessions FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_sessions TO postgres, service_role;
ALTER TABLE public.zt_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_events_select" ON public.zt_events;
CREATE POLICY "zt_events_select" ON public.zt_events FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer']));
DROP POLICY IF EXISTS "zt_events_service_role" ON public.zt_events;
CREATE POLICY "zt_events_service_role" ON public.zt_events FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_events FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_events TO postgres, service_role;
ALTER TABLE public.zt_challenges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_challenges_service_role" ON public.zt_challenges;
CREATE POLICY "zt_challenges_service_role" ON public.zt_challenges FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_challenges FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_challenges TO postgres, service_role;
GRANT USAGE, SELECT ON SEQUENCE public.zt_events_id_seq TO postgres, service_role;

NOTIFY pgrst, 'reload schema';
