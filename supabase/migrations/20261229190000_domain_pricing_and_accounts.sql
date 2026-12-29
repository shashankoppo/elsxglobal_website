-- Managed domain pricing, per-account domain policy, and per-user domain preferences.
-- Defaults live in lib/domains/pricing.ts; these tables only hold overrides.

CREATE TABLE IF NOT EXISTS public.domain_pricing_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  policy jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.domain_tld_rates (
  plan_id text PRIMARY KEY,
  rate jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.domain_price_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL,
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS domain_price_history_created_idx ON public.domain_price_history (created_at DESC);

CREATE TABLE IF NOT EXISTS public.domain_account_policies (
  user_id uuid PRIMARY KEY,
  email text,
  policy jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.domain_user_preferences (
  user_id uuid PRIMARY KEY,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.domain_watchlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  domain text NOT NULL,
  last_status text NOT NULL DEFAULT 'unknown',
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS domain_watchlist_user_domain_uidx ON public.domain_watchlist (user_id, domain);

CREATE TABLE IF NOT EXISTS public.domain_user_labels (
  service_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  note text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS domain_user_labels_user_idx ON public.domain_user_labels (user_id);

ALTER TABLE public.domain_pricing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_tld_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_account_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_watchlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_user_labels ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "domain_pricing_settings_service_role" ON public.domain_pricing_settings;
CREATE POLICY "domain_pricing_settings_service_role" ON public.domain_pricing_settings FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "domain_tld_rates_service_role" ON public.domain_tld_rates;
CREATE POLICY "domain_tld_rates_service_role" ON public.domain_tld_rates FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "domain_price_history_service_role" ON public.domain_price_history;
CREATE POLICY "domain_price_history_service_role" ON public.domain_price_history FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "domain_account_policies_service_role" ON public.domain_account_policies;
CREATE POLICY "domain_account_policies_service_role" ON public.domain_account_policies FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "domain_user_preferences_service_role" ON public.domain_user_preferences;
CREATE POLICY "domain_user_preferences_service_role" ON public.domain_user_preferences FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "domain_watchlist_service_role" ON public.domain_watchlist;
CREATE POLICY "domain_watchlist_service_role" ON public.domain_watchlist FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "domain_user_labels_service_role" ON public.domain_user_labels;
CREATE POLICY "domain_user_labels_service_role" ON public.domain_user_labels FOR ALL TO service_role USING (true) WITH CHECK (true);

GRANT ALL ON TABLE public.domain_pricing_settings, public.domain_tld_rates, public.domain_price_history,
  public.domain_account_policies, public.domain_user_preferences, public.domain_watchlist, public.domain_user_labels
  TO postgres, service_role;

NOTIFY pgrst, 'reload schema';
