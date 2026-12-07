-- Harden payment_settings operational path without wiping admin-entered secrets.
-- - Ensure singleton row exists
-- - Refresh public view (no secrets) + grants for anon/authenticated
-- - Do NOT force razorpay_enabled=true (admin toggle is SoT when keys exist)

INSERT INTO payment_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- Recreate public view without secrets (idempotent)
DROP VIEW IF EXISTS public_payment_settings;
CREATE VIEW public_payment_settings AS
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
FROM payment_settings;

GRANT SELECT ON public_payment_settings TO anon, authenticated;

-- Ensure webhook column exists (older envs)
ALTER TABLE payment_settings
  ADD COLUMN IF NOT EXISTS razorpay_webhook_secret TEXT;

COMMENT ON TABLE payment_settings IS
  'Admin-panel operational source of truth for checkout gateways. Env keys are bootstrap only when DB keys empty.';
