-- Platform app kernel + referrals + onion services

CREATE TABLE IF NOT EXISTS public.platform_apps (
  id text PRIMARY KEY,
  name text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  maturity text NOT NULL DEFAULT 'ga',
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_apps ENABLE ROW LEVEL SECURITY;
-- service_role manages; authenticated may read enabled flags
DROP POLICY IF EXISTS platform_apps_read ON public.platform_apps;
CREATE POLICY platform_apps_read ON public.platform_apps
  FOR SELECT TO authenticated USING (true);

GRANT SELECT ON public.platform_apps TO authenticated;
GRANT ALL ON public.platform_apps TO postgres, service_role, authenticator;

-- ── Referrals ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.referral_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  code text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS referral_codes_code_idx ON public.referral_codes (code);

CREATE TABLE IF NOT EXISTS public.referral_attributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code_id uuid NOT NULL REFERENCES public.referral_codes(id) ON DELETE CASCADE,
  referrer_user_id uuid NOT NULL,
  referee_user_id uuid NOT NULL,
  order_id uuid REFERENCES public.hosting_orders(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (referee_user_id)
);

CREATE TABLE IF NOT EXISTS public.referral_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attribution_id uuid NOT NULL REFERENCES public.referral_attributions(id) ON DELETE CASCADE,
  referrer_user_id uuid NOT NULL,
  order_id uuid,
  amount_paise integer NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'credited', 'paid', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz
);

CREATE INDEX IF NOT EXISTS referral_rewards_referrer_idx
  ON public.referral_rewards (referrer_user_id, status);

ALTER TABLE public.referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_attributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_rewards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS referral_codes_own ON public.referral_codes;
CREATE POLICY referral_codes_own ON public.referral_codes
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS referral_rewards_own ON public.referral_rewards;
CREATE POLICY referral_rewards_own ON public.referral_rewards
  FOR SELECT TO authenticated USING (referrer_user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON public.referral_codes TO authenticated;
GRANT SELECT ON public.referral_rewards TO authenticated;
GRANT ALL ON public.referral_codes TO postgres, service_role, authenticator;
GRANT ALL ON public.referral_attributions TO postgres, service_role, authenticator;
GRANT ALL ON public.referral_rewards TO postgres, service_role, authenticator;

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS referral_code text;

-- ── Onion services ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.onion_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  onion_hostname text,
  target_service_id uuid,
  status text NOT NULL DEFAULT 'pending_manual'
    CHECK (status IN ('pending_manual', 'provisioning', 'active', 'failed', 'disabled')),
  provider text NOT NULL DEFAULT 'tor-onion',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS onion_services_user_idx ON public.onion_services (user_id);

ALTER TABLE public.onion_services ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS onion_services_own ON public.onion_services;
CREATE POLICY onion_services_own ON public.onion_services
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON public.onion_services TO authenticated;
GRANT ALL ON public.onion_services TO postgres, service_role, authenticator;
