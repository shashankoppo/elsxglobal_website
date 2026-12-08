ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS new_customer_purchases_open boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.site_settings.new_customer_purchases_open IS
  'When false, people may still register, but a first purchase is refused.';

NOTIFY pgrst, 'reload schema';
