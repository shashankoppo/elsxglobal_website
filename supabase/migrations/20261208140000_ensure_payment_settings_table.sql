-- Standalone ensure for payment_settings (no cross-table FK / admin_users deps).
-- Original create migration also built `transactions` with FK to hosting_orders;
-- if that failed mid-file, payment_settings could be missing while later boots
-- never recovered. This file is fully idempotent.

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
  bank_account_name text DEFAULT '',
  bank_account_number text DEFAULT '',
  bank_ifsc text DEFAULT '',
  bank_name text DEFAULT '',
  custom_qr_image_url text DEFAULT '',
  stripe_enabled boolean NOT NULL DEFAULT false,
  stripe_publishable_key text DEFAULT '',
  stripe_secret_key text DEFAULT '',
  stripe_webhook_secret text DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_settings_single_row CHECK (id = 1)
);

ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS razorpay_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS razorpay_key_id text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS razorpay_key_secret text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS razorpay_mode text NOT NULL DEFAULT 'sandbox';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS razorpay_webhook_secret text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS upi_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS upi_id text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS upi_display_name text DEFAULT 'ELSxGlobal';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_transfer_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_details jsonb DEFAULT '{}'::jsonb;
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_account_name text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_account_number text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_ifsc text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_name text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS custom_qr_image_url text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_publishable_key text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_secret_key text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_webhook_secret text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;

-- Admin API uses service_role (bypasses RLS). Grants are required for PostgREST exposure.
GRANT ALL ON TABLE public.payment_settings TO postgres, service_role, authenticator;
GRANT SELECT, INSERT, UPDATE ON TABLE public.payment_settings TO authenticated;

-- Optional admin_users-backed policies (skip cleanly if admin_users missing)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'admin_users'
  ) THEN
    EXECUTE 'DROP POLICY IF EXISTS "admin_read_payment_settings" ON public.payment_settings';
    EXECUTE $p$
      CREATE POLICY "admin_read_payment_settings" ON public.payment_settings
        FOR SELECT TO authenticated
        USING (
          EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.email = (auth.jwt() ->> 'email')
            AND admin_users.is_active = true
          )
        )
    $p$;

    EXECUTE 'DROP POLICY IF EXISTS "admin_write_payment_settings" ON public.payment_settings';
    EXECUTE $p$
      CREATE POLICY "admin_write_payment_settings" ON public.payment_settings
        FOR UPDATE TO authenticated
        USING (
          EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.email = (auth.jwt() ->> 'email')
            AND admin_users.is_active = true
          )
        )
        WITH CHECK (
          EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.email = (auth.jwt() ->> 'email')
            AND admin_users.is_active = true
          )
        )
    $p$;

    EXECUTE 'DROP POLICY IF EXISTS "admin_insert_payment_settings" ON public.payment_settings';
    EXECUTE $p$
      CREATE POLICY "admin_insert_payment_settings" ON public.payment_settings
        FOR INSERT TO authenticated
        WITH CHECK (
          EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.email = (auth.jwt() ->> 'email')
            AND admin_users.is_active = true
          )
        )
    $p$;
  END IF;
END $$;

INSERT INTO public.payment_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

DROP VIEW IF EXISTS public.public_payment_settings;
CREATE VIEW public.public_payment_settings AS
SELECT
  id,
  razorpay_enabled,
  razorpay_key_id,
  razorpay_mode,
  stripe_enabled,
  stripe_publishable_key,
  upi_enabled,
  upi_id,
  upi_display_name,
  bank_transfer_enabled,
  bank_details,
  bank_account_name,
  bank_account_number,
  bank_ifsc,
  bank_name,
  custom_qr_image_url,
  updated_at
FROM public.payment_settings;

GRANT SELECT ON public.public_payment_settings TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
NOTIFY pgrst, 'reload config';
