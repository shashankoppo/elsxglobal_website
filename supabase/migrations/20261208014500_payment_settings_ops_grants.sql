-- Harden payment_settings operational path without wiping admin-entered secrets.
-- Self-contained: CREATE IF NOT EXISTS before INSERT/view/grants.

CREATE TABLE IF NOT EXISTS public.payment_settings (
  id int PRIMARY KEY DEFAULT 1,
  razorpay_enabled boolean NOT NULL DEFAULT false,
  razorpay_key_id text DEFAULT '',
  razorpay_key_secret text DEFAULT '',
  razorpay_mode text NOT NULL DEFAULT 'sandbox',
  razorpay_webhook_secret text DEFAULT '',
  upi_enabled boolean NOT NULL DEFAULT true,
  upi_id text DEFAULT '',
  upi_display_name text DEFAULT 'ELSxGlobal',
  bank_transfer_enabled boolean NOT NULL DEFAULT false,
  bank_details jsonb DEFAULT '{}'::jsonb,
  custom_qr_image_url text DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_settings_single_row CHECK (id = 1)
);

INSERT INTO public.payment_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.payment_settings
  ADD COLUMN IF NOT EXISTS razorpay_webhook_secret TEXT;

DROP VIEW IF EXISTS public.public_payment_settings;
CREATE VIEW public.public_payment_settings AS
SELECT
  id,
  razorpay_enabled,
  razorpay_key_id,
  razorpay_mode,
  upi_enabled,
  upi_id,
  upi_display_name,
  bank_transfer_enabled,
  bank_details,
  custom_qr_image_url,
  updated_at
FROM public.payment_settings;

GRANT SELECT ON public.public_payment_settings TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.payment_settings TO postgres, service_role, authenticator;

COMMENT ON TABLE public.payment_settings IS
  'Admin-panel operational source of truth for checkout gateways. Env keys are bootstrap only when DB keys empty.';

NOTIFY pgrst, 'reload schema';
