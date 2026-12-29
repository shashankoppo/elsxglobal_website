-- Enterprise Zero Trust: identity providers, directory, devices, approvals, and lists.

ALTER TABLE public.zt_settings ADD COLUMN IF NOT EXISTS config JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.zt_settings ADD COLUMN IF NOT EXISTS slug TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS zt_settings_slug_idx ON public.zt_settings (slug) WHERE slug IS NOT NULL;

ALTER TABLE public.zt_apps ADD COLUMN IF NOT EXISTS config JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.zt_apps ADD COLUMN IF NOT EXISTS client_secret_hash TEXT;
ALTER TABLE public.zt_apps DROP CONSTRAINT IF EXISTS zt_apps_kind_check;
ALTER TABLE public.zt_apps ADD CONSTRAINT zt_apps_kind_check CHECK (kind IN ('web', 'api', 'ssh', 'tcp', 'saas', 'bookmark'));

ALTER TABLE public.zt_sessions ADD COLUMN IF NOT EXISTS context JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.zt_challenges ADD COLUMN IF NOT EXISTS context JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.zt_challenges DROP CONSTRAINT IF EXISTS zt_challenges_kind_check;
ALTER TABLE public.zt_challenges ADD CONSTRAINT zt_challenges_kind_check CHECK (kind IN ('otp', 'code', 'pending', 'idp', 'oidc', 'launcher'));

ALTER TABLE public.zt_service_tokens ADD COLUMN IF NOT EXISTS allowed_ips JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.zt_gateway_rules DROP CONSTRAINT IF EXISTS zt_gateway_rules_action_check;
ALTER TABLE public.zt_gateway_rules ADD CONSTRAINT zt_gateway_rules_action_check CHECK (action IN ('block', 'allow', 'rate_limit', 'log'));

CREATE TABLE IF NOT EXISTS public.zt_idps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'oidc',
  issuer TEXT NOT NULL DEFAULT '',
  client_id TEXT NOT NULL,
  secret_cipher TEXT NOT NULL,
  groups_claim TEXT NOT NULL DEFAULT 'groups',
  trust_email BOOLEAN NOT NULL DEFAULT false,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zt_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('ip', 'email', 'domain')),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zt_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
  idp_groups JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_method TEXT NOT NULL DEFAULT '',
  last_ip TEXT NOT NULL DEFAULT '',
  last_country TEXT NOT NULL DEFAULT '',
  last_login_at TIMESTAMPTZ,
  login_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, email)
);

CREATE TABLE IF NOT EXISTS public.zt_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  device_hash TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  os TEXT NOT NULL DEFAULT '',
  browser TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'blocked')),
  last_ip TEXT NOT NULL DEFAULT '',
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, email, device_hash)
);

CREATE TABLE IF NOT EXISTS public.zt_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  app_id UUID NOT NULL REFERENCES public.zt_apps(id) ON DELETE CASCADE,
  policy_id UUID,
  email TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied', 'revoked')),
  decided_by TEXT NOT NULL DEFAULT '',
  decided_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  ip TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zt_keys (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  kid TEXT NOT NULL,
  public_jwk JSONB NOT NULL,
  private_cipher TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS zt_idps_user_idx ON public.zt_idps (user_id);
CREATE INDEX IF NOT EXISTS zt_lists_user_idx ON public.zt_lists (user_id);
CREATE INDEX IF NOT EXISTS zt_devices_user_idx ON public.zt_devices (user_id, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS zt_requests_user_idx ON public.zt_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS zt_requests_app_idx ON public.zt_requests (app_id, email, status);
CREATE INDEX IF NOT EXISTS zt_challenges_secret_idx ON public.zt_challenges (secret_hash);
CREATE INDEX IF NOT EXISTS zt_sessions_app_idx ON public.zt_sessions (app_id, email);

ALTER TABLE public.zt_idps ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_idps_service_role" ON public.zt_idps;
CREATE POLICY "zt_idps_service_role" ON public.zt_idps FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_idps FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_idps TO postgres, service_role;
ALTER TABLE public.zt_lists ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_lists_service_role" ON public.zt_lists;
CREATE POLICY "zt_lists_service_role" ON public.zt_lists FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_lists FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_lists TO postgres, service_role;
ALTER TABLE public.zt_users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_users_service_role" ON public.zt_users;
CREATE POLICY "zt_users_service_role" ON public.zt_users FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_users FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_users TO postgres, service_role;
ALTER TABLE public.zt_devices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_devices_service_role" ON public.zt_devices;
CREATE POLICY "zt_devices_service_role" ON public.zt_devices FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_devices FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_devices TO postgres, service_role;
ALTER TABLE public.zt_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_requests_service_role" ON public.zt_requests;
CREATE POLICY "zt_requests_service_role" ON public.zt_requests FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_requests FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_requests TO postgres, service_role;
ALTER TABLE public.zt_keys ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zt_keys_service_role" ON public.zt_keys;
CREATE POLICY "zt_keys_service_role" ON public.zt_keys FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.zt_keys FROM anon, authenticated;
GRANT ALL ON TABLE public.zt_keys TO postgres, service_role;
NOTIFY pgrst, 'reload schema';