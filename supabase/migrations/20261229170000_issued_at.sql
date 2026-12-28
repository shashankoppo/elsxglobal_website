-- Commercial issued dates stay separate from immutable row created_at.

ALTER TABLE public.hosting_services
  ADD COLUMN IF NOT EXISTS issued_at timestamptz;

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS issued_at timestamptz;

ALTER TABLE public.hosting_invoices
  ADD COLUMN IF NOT EXISTS issued_at timestamptz;

UPDATE public.hosting_services
SET issued_at = created_at
WHERE issued_at IS NULL AND created_at IS NOT NULL;

UPDATE public.hosting_orders
SET issued_at = created_at
WHERE issued_at IS NULL AND created_at IS NOT NULL;

UPDATE public.hosting_invoices
SET issued_at = created_at
WHERE issued_at IS NULL AND created_at IS NOT NULL;

NOTIFY pgrst, 'reload schema';
