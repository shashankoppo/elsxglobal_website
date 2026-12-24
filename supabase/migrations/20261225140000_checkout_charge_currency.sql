-- Buyer charge currency + billing region for international checkout.
-- Books stay INR on hosting_orders.total / currency. Charge fields lock the FX snapshot.

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS billing_region text;

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS charge_currency text;

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS charge_amount_minor integer;

CREATE INDEX IF NOT EXISTS hosting_orders_charge_currency_idx
  ON public.hosting_orders (charge_currency);
