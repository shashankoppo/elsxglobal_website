-- Marketplace / App Store + edge control plane + payment provider audit
-- Modular commerce extensions. CDN/WAF SKUs are beta — fulfillment may be manual until edge adapters are online.

-- ── Marketplace ──────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.marketplace_publishers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid,
  slug text NOT NULL UNIQUE,
  display_name text NOT NULL,
  website text,
  support_email text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'suspended', 'rejected')),
  verified_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketplace_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  publisher_id uuid REFERENCES public.marketplace_publishers(id) ON DELETE SET NULL,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  tagline text,
  description text,
  category text NOT NULL DEFAULT 'integration'
    CHECK (category IN (
      'integration', 'panel', 'security', 'backup', 'analytics',
      'ai', 'devops', 'commerce', 'edge', 'other'
    )),
  visibility text NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'unlisted', 'private')),
  maturity text NOT NULL DEFAULT 'ga'
    CHECK (maturity IN ('ga', 'beta', 'alpha', 'roadmap')),
  pricing_model text NOT NULL DEFAULT 'free'
    CHECK (pricing_model IN ('free', 'paid_plan', 'usage', 'private_offer')),
  plan_id text,
  price_monthly_paise integer NOT NULL DEFAULT 0,
  icon_url text,
  homepage_url text,
  install_kind text NOT NULL DEFAULT 'entitlement'
    CHECK (install_kind IN ('entitlement', 'addon', 'connector', 'manual')),
  connector_id text,
  requires_review boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'in_review', 'published', 'rejected', 'archived')),
  published_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS marketplace_listings_status_idx
  ON public.marketplace_listings (status, visibility);
CREATE INDEX IF NOT EXISTS marketplace_listings_category_idx
  ON public.marketplace_listings (category);

CREATE TABLE IF NOT EXISTS public.marketplace_listing_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE CASCADE,
  version text NOT NULL,
  changelog text,
  artifact_uri text,
  checksum_sha256 text,
  is_latest boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, version)
);

CREATE TABLE IF NOT EXISTS public.marketplace_installs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE CASCADE,
  version_id uuid REFERENCES public.marketplace_listing_versions(id) ON DELETE SET NULL,
  user_id uuid NOT NULL,
  org_id uuid,
  order_id uuid REFERENCES public.hosting_orders(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('pending', 'active', 'suspended', 'uninstalled', 'failed')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  installed_at timestamptz NOT NULL DEFAULT now(),
  uninstalled_at timestamptz,
  UNIQUE (listing_id, user_id)
);

CREATE INDEX IF NOT EXISTS marketplace_installs_user_idx
  ON public.marketplace_installs (user_id, status);

CREATE TABLE IF NOT EXISTS public.marketplace_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title text,
  body text,
  status text NOT NULL DEFAULT 'published'
    CHECK (status IN ('published', 'hidden', 'flagged')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.marketplace_private_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid REFERENCES public.marketplace_listings(id) ON DELETE SET NULL,
  quote_id uuid REFERENCES public.sales_quotes(id) ON DELETE SET NULL,
  buyer_user_id uuid,
  buyer_org_id uuid,
  amount_paise integer NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'sent', 'accepted', 'expired', 'cancelled')),
  valid_until timestamptz,
  terms text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ── Edge control plane (policy store — adapters push when online) ─────────────

CREATE TABLE IF NOT EXISTS public.edge_cdn_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  org_id uuid,
  name text NOT NULL,
  domain text,
  origin_url text,
  cache_ttl_seconds integer NOT NULL DEFAULT 3600,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'provisioning', 'active', 'failed', 'disabled')),
  provider text NOT NULL DEFAULT 'manual',
  external_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS edge_cdn_policies_user_idx
  ON public.edge_cdn_policies (user_id);

CREATE TABLE IF NOT EXISTS public.edge_waf_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  org_id uuid,
  name text NOT NULL,
  mode text NOT NULL DEFAULT 'detect'
    CHECK (mode IN ('detect', 'block')),
  ruleset text NOT NULL DEFAULT 'owasp_core',
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'provisioning', 'active', 'failed', 'disabled')),
  provider text NOT NULL DEFAULT 'manual',
  external_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS edge_waf_policies_user_idx
  ON public.edge_waf_policies (user_id);

-- ── Payment provider selection on orders ─────────────────────────────────────

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS payment_provider text DEFAULT 'razorpay';

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text;

CREATE INDEX IF NOT EXISTS hosting_orders_stripe_pi_idx
  ON public.hosting_orders (stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;

-- ── RLS ──────────────────────────────────────────────────────────────────────

ALTER TABLE public.marketplace_publishers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_listing_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_installs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_private_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edge_cdn_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edge_waf_policies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketplace_listings_public_read ON public.marketplace_listings;
CREATE POLICY marketplace_listings_public_read ON public.marketplace_listings
  FOR SELECT USING (status = 'published' AND visibility = 'public');

DROP POLICY IF EXISTS marketplace_installs_own ON public.marketplace_installs;
CREATE POLICY marketplace_installs_own ON public.marketplace_installs
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS marketplace_reviews_own ON public.marketplace_reviews;
CREATE POLICY marketplace_reviews_own ON public.marketplace_reviews
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS edge_cdn_own ON public.edge_cdn_policies;
CREATE POLICY edge_cdn_own ON public.edge_cdn_policies
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS edge_waf_own ON public.edge_waf_policies;
CREATE POLICY edge_waf_own ON public.edge_waf_policies
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
