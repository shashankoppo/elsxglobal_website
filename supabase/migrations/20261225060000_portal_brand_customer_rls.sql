-- Portal brand reads use the signed-in (or anon) client.
-- Customers cannot SELECT parent reseller commercial rows. These views
-- expose only public brand-kit columns. Session view is limited to the
-- caller's own reseller row or a linked reseller_customers parent.
-- Public storefront view lists active slug brand cards only.

ALTER TABLE public.resellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reseller_customers ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.reseller_customers TO authenticated;
GRANT ALL ON TABLE public.reseller_customers TO postgres, service_role, authenticator;

DROP VIEW IF EXISTS public.reseller_brand_for_session;
CREATE VIEW public.reseller_brand_for_session
WITH (security_barrier = true, security_invoker = false)
AS
SELECT
  r.id,
  r.company_name,
  r.brand_logo_url,
  r.brand_support_email,
  r.brand_primary_color,
  r.brand_tagline,
  r.brand_website_url
FROM public.resellers r
WHERE r.user_id = auth.uid()
   OR EXISTS (
     SELECT 1
     FROM public.reseller_customers rc
     WHERE rc.reseller_id = r.id
       AND rc.customer_user_id = auth.uid()
   );

DROP VIEW IF EXISTS public.reseller_public_storefront_brand;
CREATE VIEW public.reseller_public_storefront_brand
WITH (security_barrier = true, security_invoker = false)
AS
SELECT
  r.id,
  r.storefront_slug,
  r.company_name,
  r.brand_logo_url,
  r.brand_support_email,
  r.brand_primary_color,
  r.brand_tagline,
  r.brand_website_url
FROM public.resellers r
WHERE r.status = 'active'
  AND r.storefront_slug IS NOT NULL;

REVOKE ALL ON TABLE public.reseller_brand_for_session FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.reseller_brand_for_session TO authenticated;
GRANT ALL ON TABLE public.reseller_brand_for_session TO postgres, service_role, authenticator;

REVOKE ALL ON TABLE public.reseller_public_storefront_brand FROM PUBLIC;
GRANT SELECT ON TABLE public.reseller_public_storefront_brand TO anon, authenticated;
GRANT ALL ON TABLE public.reseller_public_storefront_brand TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
