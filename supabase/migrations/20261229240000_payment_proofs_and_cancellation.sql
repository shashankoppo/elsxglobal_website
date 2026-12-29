-- Private payment proofs, a retryable cancelled-payment state, and tighter
-- customer writes on orders and transactions.

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

-- ── Payment proofs ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.payment_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.hosting_orders(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  uploaded_by uuid NOT NULL,
  content_type text NOT NULL,
  file_name text NOT NULL DEFAULT 'proof',
  byte_size integer NOT NULL,
  content bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_proofs_type_chk CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')),
  CONSTRAINT payment_proofs_size_chk CHECK (byte_size > 0 AND byte_size <= 5242880)
);
CREATE INDEX IF NOT EXISTS payment_proofs_order_idx ON public.payment_proofs (order_id, created_at DESC);
ALTER TABLE public.payment_proofs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "payment_proofs_service_role" ON public.payment_proofs;
CREATE POLICY "payment_proofs_service_role" ON public.payment_proofs
  FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.payment_proofs FROM anon, authenticated;
GRANT ALL ON TABLE public.payment_proofs TO postgres, service_role;

-- ── Claim accepts orders whose last payment attempt was cancelled ───────────
CREATE OR REPLACE FUNCTION public.claim_order_for_fulfillment(p_order_id UUID)
RETURNS public.hosting_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $body$
DECLARE
  v_order public.hosting_orders;
BEGIN
  UPDATE public.hosting_orders
  SET
    status         = 'provisioning',
    payment_status = 'paid',
    updated_at     = now()
  WHERE id = p_order_id
    AND status IN ('pending', 'pending_payment', 'pending_verification', 'processing', 'paid', 'payment_failed', 'payment_cancelled')
  RETURNING * INTO v_order;
  RETURN v_order;
END;
$body$;
REVOKE ALL ON FUNCTION public.claim_order_for_fulfillment(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_order_for_fulfillment(UUID) TO service_role;

-- ── Customer order writes ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.guard_hosting_order_customer_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'authenticated' THEN
    IF (to_jsonb(NEW) - 'status' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at') THEN
      RAISE EXCEPTION 'order money fields are locked';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'customers may only cancel an unpaid order';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP POLICY IF EXISTS "update_own_hosting_orders" ON public.hosting_orders;
CREATE POLICY "update_own_hosting_orders" ON public.hosting_orders
  FOR UPDATE TO authenticated
  USING (
    status IN ('pending', 'pending_payment', 'payment_failed', 'payment_cancelled')
    AND (user_id = auth.uid() OR public.is_active_customer_seat(user_id::text, ARRAY['billing', 'operator']))
  )
  WITH CHECK (
    status IN ('pending', 'pending_payment', 'payment_failed', 'payment_cancelled', 'cancelled')
    AND (user_id = auth.uid() OR public.is_active_customer_seat(user_id::text, ARRAY['billing', 'operator']))
  );

-- Orders are priced and created by the checkout server.
DROP POLICY IF EXISTS "insert_own_hosting_orders" ON public.hosting_orders;
DROP POLICY IF EXISTS "owner_insert_transactions" ON public.transactions;
DROP POLICY IF EXISTS "transactions_service_role" ON public.transactions;
CREATE POLICY "transactions_service_role" ON public.transactions
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX IF NOT EXISTS transactions_order_idx ON public.transactions (order_id, created_at DESC);

UPDATE public.hosting_orders
SET payment_method = 'razorpay'
WHERE payment_method IS NULL AND razorpay_order_id IS NOT NULL;

-- ── Trust badges: NameSilo is the domain reseller partner ───────────────────
UPDATE public.site_settings s
SET trust_badges = (
  SELECT jsonb_build_array(jsonb_build_object(
      'id', 'namesilo-reseller',
      'name', 'NameSilo Authorized Reseller',
      'logo_url', '',
      'verify_url', 'https://www.namesilo.com',
      'verified', true,
      'display', true
    )) || COALESCE((
      SELECT jsonb_agg(b)
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s.trust_badges) = 'array' THEN s.trust_badges ELSE '[]'::jsonb END) b
      WHERE COALESCE(b->>'id', '') NOT IN ('meta-partner', 'godaddy-reseller', 'aws-partner', 'microsoft-partner', 'google-cloud', 'namesilo-reseller')
        AND COALESCE(b->>'name', '') !~* '^(meta business partner|godaddy authorized reseller|aws partner network|microsoft cloud partner|google cloud partner)$'
    ), '[]'::jsonb)
),
updated_at = now();

-- ── Schema gaps ──────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public) VALUES ('qr-uploads', 'qr-uploads', true)
    ON CONFLICT (id) DO NOTHING;
  END IF;
  IF to_regclass('storage.objects') IS NOT NULL THEN
    DROP POLICY IF EXISTS "public_read_qr_uploads" ON storage.objects;
    CREATE POLICY "public_read_qr_uploads" ON storage.objects
      FOR SELECT TO anon, authenticated USING (bucket_id = 'qr-uploads');
    DROP POLICY IF EXISTS "auth_upload_qr_uploads" ON storage.objects;
    CREATE POLICY "auth_upload_qr_uploads" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'qr-uploads');
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'storage policies skipped';
END $$;

ALTER TABLE public.platform_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "platform_versions_service_role" ON public.platform_versions;
CREATE POLICY "platform_versions_service_role" ON public.platform_versions
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.increment_service_quota(p_user_id uuid, p_product_type text, p_amount numeric)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.service_quotas
  SET quota_used = quota_used + GREATEST(COALESCE(p_amount, 0), 0)
  WHERE user_id = p_user_id AND product_type = p_product_type;
$$;
REVOKE ALL ON FUNCTION public.increment_service_quota(uuid, text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_service_quota(uuid, text, numeric) TO service_role;

CREATE OR REPLACE FUNCTION public.credit_referral_reward(p_reward_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reward public.referral_rewards;
  v_balance integer;
BEGIN
  UPDATE public.referral_rewards
  SET status = 'credited', settled_at = now()
  WHERE id = p_reward_id AND status = 'pending' AND amount_paise > 0
  RETURNING * INTO v_reward;
  IF v_reward.id IS NULL THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.credit_balances (user_id, balance_paise, lifetime_credited_paise, updated_at)
  VALUES (v_reward.referrer_user_id, v_reward.amount_paise, v_reward.amount_paise, now())
  ON CONFLICT (user_id) DO UPDATE
    SET balance_paise = public.credit_balances.balance_paise + EXCLUDED.balance_paise,
        lifetime_credited_paise = COALESCE(public.credit_balances.lifetime_credited_paise, 0) + EXCLUDED.balance_paise,
        updated_at = now()
  RETURNING balance_paise INTO v_balance;

  INSERT INTO public.credit_ledger (user_id, amount_paise, balance_after_paise, type, description, reference_id)
  VALUES (v_reward.referrer_user_id, v_reward.amount_paise, v_balance, 'promo', 'Referral reward credit', v_reward.id::text);
  RETURN v_balance;
END;
$$;
REVOKE ALL ON FUNCTION public.credit_referral_reward(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_referral_reward(uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
