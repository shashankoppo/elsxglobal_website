-- Invoice writers store payment_method, paid_date, transaction_id, and notes.
-- Add the columns when an older CREATE TABLE omitted them.

ALTER TABLE public.hosting_invoices
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS paid_date timestamptz,
  ADD COLUMN IF NOT EXISTS transaction_id text,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

NOTIFY pgrst, 'reload schema';
