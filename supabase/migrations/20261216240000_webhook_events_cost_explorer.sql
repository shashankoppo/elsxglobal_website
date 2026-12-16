-- Razorpay webhook event idempotency + international tax id on orders

CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'razorpay',
  event_id text NOT NULL,
  event_type text,
  payment_id text,
  razorpay_order_id text,
  hosting_order_id uuid REFERENCES public.hosting_orders(id) ON DELETE SET NULL,
  payload_hash text,
  status text NOT NULL DEFAULT 'processed',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_webhook_events_provider_event_uidx UNIQUE (provider, event_id)
);

CREATE INDEX IF NOT EXISTS payment_webhook_events_created_idx
  ON public.payment_webhook_events (created_at DESC);

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS foreign_tax_id text;

ALTER TABLE public.payment_settings
  ADD COLUMN IF NOT EXISTS stripe_mode text;

COMMENT ON COLUMN public.payment_settings.stripe_mode IS
  'Honesty: Stripe charge path is not implemented. Keep stripe_enabled=false until MoR ships.';

ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
-- service_role only for inserts; no authenticated policies (staff via service client)
