-- Sales quotes: persist buyer country / tax profile used at quote time.
-- Tax amount stays in tax_paise (INR paise). Settlement stays INR.
-- Idempotent (AGENTS.md 3.4)

ALTER TABLE public.sales_quotes
  ADD COLUMN IF NOT EXISTS billing_country text;

ALTER TABLE public.sales_quotes
  ADD COLUMN IF NOT EXISTS tax_profile text;

ALTER TABLE public.sales_quotes
  ADD COLUMN IF NOT EXISTS buyer_gstin text;
