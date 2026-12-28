-- Quote line items, revisions, discounts, and admin-editable mail templates.
-- Idempotent for migrate.mjs re-runs.

ALTER TABLE public.sales_quotes
  ADD COLUMN IF NOT EXISTS discount_paise integer NOT NULL DEFAULT 0;

ALTER TABLE public.sales_quotes
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

ALTER TABLE public.sales_quotes
  ADD COLUMN IF NOT EXISTS customer_email text;

ALTER TABLE public.sales_quotes
  ADD COLUMN IF NOT EXISTS customer_name text;

ALTER TABLE public.sales_quotes
  DROP CONSTRAINT IF EXISTS sales_quotes_status_chk;

ALTER TABLE public.sales_quotes
  ADD CONSTRAINT sales_quotes_status_chk CHECK (
    status IN ('draft', 'sent', 'accepted', 'declined', 'rejected', 'expired', 'converted')
  );

CREATE TABLE IF NOT EXISTS public.sales_quote_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES public.sales_quotes(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  description text NOT NULL,
  quantity numeric NOT NULL DEFAULT 1,
  unit_paise integer NOT NULL DEFAULT 0,
  amount_paise integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sales_quote_lines_quote_idx
  ON public.sales_quote_lines (quote_id, sort_order);

CREATE TABLE IF NOT EXISTS public.sales_quote_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES public.sales_quotes(id) ON DELETE CASCADE,
  version integer NOT NULL,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  actor_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quote_id, version)
);

CREATE INDEX IF NOT EXISTS sales_quote_revisions_quote_idx
  ON public.sales_quote_revisions (quote_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.mail_template_overrides (
  event_id text PRIMARY KEY,
  subject text NOT NULL DEFAULT '',
  body_html text NOT NULL DEFAULT '',
  body_text text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sales_quote_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_quote_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mail_template_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_sales_quote_lines" ON public.sales_quote_lines;
CREATE POLICY "select_own_sales_quote_lines" ON public.sales_quote_lines
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sales_quotes q
      WHERE q.id = quote_id AND q.user_id = auth.uid()
    )
  );

GRANT SELECT ON public.sales_quote_lines TO authenticated;
