-- Module license kernel: expiry, size tiers, feature flags, white-label, usage.
-- Every sellable product can hold a row here. Reseller panel is the first holder.

CREATE TABLE IF NOT EXISTS public.module_licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id TEXT NOT NULL,
  holder_type TEXT NOT NULL CHECK (holder_type IN ('user', 'org', 'reseller', 'dedicated')),
  holder_id TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'starter',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'grace', 'expired', 'suspended', 'revoked')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  grace_until TIMESTAMPTZ,
  seats INTEGER NOT NULL DEFAULT 1,
  feature_flags JSONB NOT NULL DEFAULT '{}'::jsonb,
  white_label_enabled BOOLEAN NOT NULL DEFAULT false,
  white_label_domain TEXT,
  hide_platform_brand BOOLEAN NOT NULL DEFAULT false,
  sku_id TEXT,
  meter_product TEXT NOT NULL DEFAULT 'license',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, holder_type, holder_id)
);

CREATE INDEX IF NOT EXISTS module_licenses_holder_idx
  ON public.module_licenses (holder_type, holder_id);

CREATE INDEX IF NOT EXISTS module_licenses_expires_idx
  ON public.module_licenses (expires_at);

ALTER TABLE public.module_licenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS module_licenses_no_direct ON public.module_licenses;
CREATE POLICY module_licenses_no_direct
  ON public.module_licenses
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.module_license_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  license_id UUID NOT NULL REFERENCES public.module_licenses(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  holder_id TEXT NOT NULL,
  quantity NUMERIC NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'requests',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS module_license_usage_license_idx
  ON public.module_license_usage (license_id, recorded_at DESC);

ALTER TABLE public.module_license_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS module_license_usage_no_direct ON public.module_license_usage;
CREATE POLICY module_license_usage_no_direct
  ON public.module_license_usage
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

-- Grandfather currently active resellers with a 365-day starter panel license.
INSERT INTO public.module_licenses (
  product_id, holder_type, holder_id, tier, status,
  issued_at, expires_at, grace_until, seats, feature_flags,
  white_label_enabled, hide_platform_brand, sku_id, meter_product
)
SELECT
  'reseller_panel',
  'reseller',
  r.id::text,
  'starter',
  'active',
  now(),
  now() + interval '365 days',
  now() + interval '372 days',
  2,
  '{"console":true,"customers":true,"orders":true,"catalog":true,"storefront":true,"ledger":true,"api_keys":true,"webhooks":false,"white_label":true,"custom_domain":false,"hide_platform_brand":false,"modules":false,"dedicated_instance":false}'::jsonb,
  true,
  false,
  'reseller-panel-license-starter',
  'reseller_api'
FROM public.resellers r
WHERE r.status = 'active'
ON CONFLICT (product_id, holder_type, holder_id) DO NOTHING;
