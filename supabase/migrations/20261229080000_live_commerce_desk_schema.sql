-- Live commerce desks: keep customer orders, services, and payment rows readable.
-- Creates missing ledger tables and staff columns without seeding demo data.

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS user_email text,
  ADD COLUMN IF NOT EXISTS payment_status text,
  ADD COLUMN IF NOT EXISTS domain text,
  ADD COLUMN IF NOT EXISTS plan_name text,
  ADD COLUMN IF NOT EXISTS razorpay_order_id text;

ALTER TABLE public.hosting_services
  ADD COLUMN IF NOT EXISTS org_id uuid,
  ADD COLUMN IF NOT EXISTS reseller_id uuid,
  ADD COLUMN IF NOT EXISTS hostname text,
  ADD COLUMN IF NOT EXISTS ipv6_address text,
  ADD COLUMN IF NOT EXISTS billing_cycle text DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS tier text DEFAULT 'cloud',
  ADD COLUMN IF NOT EXISTS os_template text,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS provisioning_mode text DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS setup_status text,
  ADD COLUMN IF NOT EXISTS adapter text,
  ADD COLUMN IF NOT EXISTS node_id uuid,
  ADD COLUMN IF NOT EXISTS external_id text,
  ADD COLUMN IF NOT EXISTS ssh_port integer DEFAULT 22,
  ADD COLUMN IF NOT EXISTS web_console_url text,
  ADD COLUMN IF NOT EXISTS control_panel_url text,
  ADD COLUMN IF NOT EXISTS next_renewal_at timestamptz,
  ADD COLUMN IF NOT EXISTS renewal_date timestamptz,
  ADD COLUMN IF NOT EXISTS plan_id text;

CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.hosting_orders(id) ON DELETE CASCADE,
  user_id uuid,
  amount numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  gateway text,
  gateway_transaction_id text,
  status text NOT NULL DEFAULT 'initiated',
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.hosting_orders(id) ON DELETE SET NULL,
  user_id uuid,
  customer_email text,
  amount numeric NOT NULL DEFAULT 0,
  amount_paise integer,
  currency text NOT NULL DEFAULT 'INR',
  gateway text,
  gateway_transaction_id text,
  status text NOT NULL DEFAULT 'initiated',
  notes text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS customer_email text,
  ADD COLUMN IF NOT EXISTS amount_paise integer,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS metadata jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_transactions_created ON public.transactions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_order ON public.transactions (order_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_created ON public.payment_transactions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_order ON public.payment_transactions (order_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_status ON public.payment_transactions (status);

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_read_transactions" ON public.transactions;
CREATE POLICY "owner_read_transactions" ON public.transactions
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_read_transactions" ON public.transactions;
CREATE POLICY "admin_read_transactions" ON public.transactions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE admin_users.email = (auth.jwt() ->> 'email')
      AND admin_users.is_active = true
    )
  );

DROP POLICY IF EXISTS "owner_read_payment_transactions" ON public.payment_transactions;
CREATE POLICY "owner_read_payment_transactions" ON public.payment_transactions
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_read_payment_transactions" ON public.payment_transactions;
CREATE POLICY "admin_read_payment_transactions" ON public.payment_transactions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE admin_users.email = (auth.jwt() ->> 'email')
      AND admin_users.is_active = true
    )
  );

GRANT ALL ON TABLE public.transactions TO postgres, service_role, authenticator;
GRANT SELECT ON TABLE public.transactions TO authenticated;
GRANT ALL ON TABLE public.payment_transactions TO postgres, service_role, authenticator;
GRANT SELECT ON TABLE public.payment_transactions TO authenticated;

NOTIFY pgrst, 'reload schema';
NOTIFY pgrst, 'reload config';
