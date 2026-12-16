-- International tax profile fields on orders (INR settlement still required)

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS billing_country text NOT NULL DEFAULT 'IN';

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS tax_profile text NOT NULL DEFAULT 'IN_B2C';

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS buyer_gstin text;

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS place_of_supply text;

ALTER TABLE public.hosting_invoices
  ADD COLUMN IF NOT EXISTS billing_country text;

ALTER TABLE public.hosting_invoices
  ADD COLUMN IF NOT EXISTS tax_profile text;

ALTER TABLE public.hosting_invoices
  ADD COLUMN IF NOT EXISTS buyer_gstin text;

CREATE INDEX IF NOT EXISTS hosting_orders_billing_country_idx
  ON public.hosting_orders (billing_country);

CREATE INDEX IF NOT EXISTS hosting_orders_tax_profile_idx
  ON public.hosting_orders (tax_profile);
