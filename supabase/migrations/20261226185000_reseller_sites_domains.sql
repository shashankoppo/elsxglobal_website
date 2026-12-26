-- Reseller public website + custom hostname.
-- Checkout and invoices stay on VaultHost. TLS for a partner hostname is
-- issued only after the hostname is attached on the platform edge.

ALTER TABLE public.resellers
  ADD COLUMN IF NOT EXISTS site_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS custom_domain TEXT,
  ADD COLUMN IF NOT EXISTS domain_status TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS domain_verify_token TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_resellers_custom_domain
  ON public.resellers (lower(custom_domain))
  WHERE custom_domain IS NOT NULL;

COMMENT ON COLUMN public.resellers.site_config IS
  'Published reseller website copy, template, and section flags. Public /r/{slug} and verified custom domains render this.';
COMMENT ON COLUMN public.resellers.custom_domain IS
  'Partner hostname after DNS verification. Routing works only when domain_status = verified.';
COMMENT ON COLUMN public.resellers.domain_status IS
  'none | pending | verified';

CREATE OR REPLACE FUNCTION public.lookup_reseller_public_host(p_host text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.storefront_slug
    FROM public.resellers r
   WHERE r.status = 'active'
     AND r.storefront_slug IS NOT NULL
     AND r.custom_domain IS NOT NULL
     AND r.domain_status = 'verified'
     AND lower(r.custom_domain) = lower(trim(both FROM coalesce(p_host, '')))
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.lookup_reseller_public_host(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_reseller_public_host(text) TO anon, authenticated, service_role;
