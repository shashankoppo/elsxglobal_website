-- Retainer hour ledger, sales quotes, renewal payment-link dunning
-- Idempotent (AGENTS.md 3.4)

CREATE TABLE IF NOT EXISTS public.retainer_hour_ledgers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  service_id uuid REFERENCES public.hosting_services(id) ON DELETE SET NULL,
  order_id uuid REFERENCES public.hosting_orders(id) ON DELETE SET NULL,
  plan_id text,
  period_start date NOT NULL,
  period_end date NOT NULL,
  hours_included numeric(8,2) NOT NULL DEFAULT 0,
  hours_used numeric(8,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT retainer_hour_ledgers_status_chk CHECK (status IN ('open', 'closed', 'exhausted')),
  CONSTRAINT retainer_hour_ledgers_hours_chk CHECK (hours_used >= 0 AND hours_included >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS retainer_hour_ledgers_user_period_plan_uidx
  ON public.retainer_hour_ledgers (user_id, plan_id, period_start);

CREATE INDEX IF NOT EXISTS retainer_hour_ledgers_user_idx
  ON public.retainer_hour_ledgers (user_id, status);

CREATE TABLE IF NOT EXISTS public.retainer_hour_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ledger_id uuid NOT NULL REFERENCES public.retainer_hour_ledgers(id) ON DELETE CASCADE,
  hours numeric(8,2) NOT NULL,
  note text,
  ticket_id uuid,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT retainer_hour_entries_hours_chk CHECK (hours <> 0)
);

CREATE INDEX IF NOT EXISTS retainer_hour_entries_ledger_idx
  ON public.retainer_hour_entries (ledger_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.sales_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_number text UNIQUE NOT NULL,
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  org_id uuid,
  status text NOT NULL DEFAULT 'draft',
  plan_id text,
  billing_cycle text NOT NULL DEFAULT 'monthly',
  amount_paise integer NOT NULL DEFAULT 0,
  tax_paise integer NOT NULL DEFAULT 0,
  total_paise integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  valid_until timestamptz,
  notes text,
  checkout_order_id uuid REFERENCES public.hosting_orders(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sales_quotes_status_chk CHECK (
    status IN ('draft', 'sent', 'accepted', 'declined', 'expired', 'converted')
  )
);

CREATE INDEX IF NOT EXISTS sales_quotes_status_idx ON public.sales_quotes (status, created_at DESC);
CREATE INDEX IF NOT EXISTS sales_quotes_lead_idx ON public.sales_quotes (lead_id);

CREATE TABLE IF NOT EXISTS public.renewal_payment_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL REFERENCES public.hosting_services(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invoice_id uuid REFERENCES public.hosting_invoices(id) ON DELETE SET NULL,
  reminder_day integer,
  amount_paise integer NOT NULL DEFAULT 0,
  razorpay_payment_link_id text,
  short_url text,
  status text NOT NULL DEFAULT 'created',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT renewal_payment_links_status_chk CHECK (
    status IN ('created', 'sent', 'paid', 'expired', 'failed')
  )
);

CREATE INDEX IF NOT EXISTS renewal_payment_links_service_idx
  ON public.renewal_payment_links (service_id, created_at DESC);

ALTER TABLE public.retainer_hour_ledgers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.retainer_hour_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renewal_payment_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_retainer_ledgers" ON public.retainer_hour_ledgers;
CREATE POLICY "select_own_retainer_ledgers" ON public.retainer_hour_ledgers
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_own_retainer_entries" ON public.retainer_hour_entries;
CREATE POLICY "select_own_retainer_entries" ON public.retainer_hour_entries
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.retainer_hour_ledgers l
      WHERE l.id = ledger_id AND l.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "select_own_sales_quotes" ON public.sales_quotes;
CREATE POLICY "select_own_sales_quotes" ON public.sales_quotes
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_own_renewal_payment_links" ON public.renewal_payment_links;
CREATE POLICY "select_own_renewal_payment_links" ON public.renewal_payment_links
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT ON public.retainer_hour_ledgers TO authenticated;
GRANT SELECT ON public.retainer_hour_entries TO authenticated;
GRANT SELECT ON public.sales_quotes TO authenticated;
GRANT SELECT ON public.renewal_payment_links TO authenticated;
