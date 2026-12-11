-- Subscription rows are tied to the server they renew, and a renewal payment
-- points at that server instead of creating a second one.

ALTER TABLE public.hosting_subscriptions
  ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.hosting_services(id) ON DELETE SET NULL;

ALTER TABLE public.hosting_subscriptions
  ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS hosting_subscriptions_service_uidx
  ON public.hosting_subscriptions (service_id)
  WHERE service_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_hosting_subscriptions_org
  ON public.hosting_subscriptions (org_id);

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS renewal_service_id uuid REFERENCES public.hosting_services(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_hosting_orders_renewal_service
  ON public.hosting_orders (renewal_service_id);
