-- Public reseller storefront slug (customer-facing /r/[slug], not wholesale API)

ALTER TABLE public.resellers
  ADD COLUMN IF NOT EXISTS storefront_slug TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_resellers_storefront_slug
  ON public.resellers (storefront_slug)
  WHERE storefront_slug IS NOT NULL;

COMMENT ON COLUMN public.resellers.storefront_slug IS
  'Public customer storefront path /r/{slug}. Wholesale margin and tax IDs stay private.';
