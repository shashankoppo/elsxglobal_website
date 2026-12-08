-- Ensure payment_settings exists before ops (self-contained; safe if table already present).
-- Keys still come from Coolify env / admin DB; this only ensures row + public view grants.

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

ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS razorpay_webhook_secret text DEFAULT '';
GRANT ALL ON TABLE public.payment_settings TO postgres, service_role, authenticator;

INSERT INTO public.payment_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- Do NOT force-enable when admin explicitly disabled a configured row.
-- Only enable when still at default false AND no key_id stored yet (env bootstrap path).
UPDATE public.payment_settings
SET razorpay_enabled = true,
    updated_at = now()
WHERE id = 1
  AND razorpay_enabled = false
  AND COALESCE(razorpay_key_id, '') = '';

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
