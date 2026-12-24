-- Checkout idempotency + atomic coupon/wallet commits.
-- Fail closed: retries reuse the same order; concurrent redeems cannot overshoot.

CREATE TABLE IF NOT EXISTS public.checkout_idempotency (
  user_id uuid NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  order_id uuid NOT NULL,
  response jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS checkout_idempotency_order_idx
  ON public.checkout_idempotency (order_id);

ALTER TABLE public.checkout_idempotency ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS checkout_idempotency_no_direct ON public.checkout_idempotency;
CREATE POLICY checkout_idempotency_no_direct
  ON public.checkout_idempotency
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

CREATE OR REPLACE FUNCTION public.increment_coupon_use(p_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated integer;
BEGIN
  UPDATE public.hosting_coupons
     SET current_uses = COALESCE(current_uses, 0) + 1
   WHERE upper(code) = upper(p_code)
     AND (max_uses IS NULL OR COALESCE(current_uses, 0) < max_uses);
  GET DIAGNOSTICS updated = ROW_COUNT;
  RETURN updated = 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.debit_wallet_paise(p_user_id uuid, p_paise integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  next_balance integer;
BEGIN
  IF p_paise IS NULL OR p_paise <= 0 THEN
    RAISE EXCEPTION 'debit amount must be positive';
  END IF;
  UPDATE public.credit_balances
     SET balance_paise = balance_paise - p_paise,
         updated_at = now()
   WHERE user_id = p_user_id
     AND balance_paise >= p_paise
  RETURNING balance_paise INTO next_balance;
  IF next_balance IS NULL THEN
    RAISE EXCEPTION 'insufficient wallet balance';
  END IF;
  RETURN next_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_coupon_use(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.debit_wallet_paise(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_coupon_use(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.debit_wallet_paise(uuid, integer) TO service_role;
