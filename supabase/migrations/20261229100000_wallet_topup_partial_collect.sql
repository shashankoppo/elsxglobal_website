-- Wallet top-up rows and invoice wallet remainder for partial collection.
-- Idempotent for migrate.mjs re-runs. No demo rows.

ALTER TABLE public.hosting_invoices
  ADD COLUMN IF NOT EXISTS wallet_applied_paise integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.wallet_topups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payer_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_paise integer NOT NULL CHECK (amount_paise >= 100),
  razorpay_order_id text,
  razorpay_payment_id text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_wallet_topups_user
  ON public.wallet_topups (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_topups_razorpay_order
  ON public.wallet_topups (razorpay_order_id)
  WHERE razorpay_order_id IS NOT NULL;

ALTER TABLE public.wallet_topups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_wallet_topups" ON public.wallet_topups;
CREATE POLICY "select_own_wallet_topups" ON public.wallet_topups
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR auth.uid() = payer_user_id);

NOTIFY pgrst, 'reload schema';
