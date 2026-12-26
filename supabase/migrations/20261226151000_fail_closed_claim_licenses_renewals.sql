-- Fail-closed payments, license renewals, VDR share NDA, subscription paise.
-- Idempotent. Never writes confirmed_at.

-- ── claim_order_for_fulfillment accepts pending_verification and paid ────────
DO $$
BEGIN
  IF to_regclass('public.hosting_orders') IS NULL THEN
    RETURN;
  END IF;

  EXECUTE $fn$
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
        AND status IN ('pending', 'pending_payment', 'pending_verification', 'processing', 'paid')
      RETURNING * INTO v_order;
      RETURN v_order;
    END;
    $body$;
  $fn$;

  EXECUTE 'REVOKE ALL ON FUNCTION public.claim_order_for_fulfillment(UUID) FROM PUBLIC';
  EXECUTE 'REVOKE ALL ON FUNCTION public.claim_order_for_fulfillment(UUID) FROM authenticated';
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.claim_order_for_fulfillment(UUID) TO service_role';

  EXECUTE 'DROP POLICY IF EXISTS "update_own_hosting_orders" ON public.hosting_orders';
  EXECUTE $p$
    CREATE POLICY "update_own_hosting_orders" ON public.hosting_orders FOR UPDATE
      TO authenticated
      USING (auth.uid() = user_id AND status IN ('pending', 'pending_payment'))
      WITH CHECK (
        auth.uid() = user_id
        AND status IN ('pending', 'pending_payment', 'pending_verification', 'cancelled')
      )
  $p$;
END $$;

-- ── hosting_subscriptions.amount_paise ───────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.hosting_subscriptions') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'ALTER TABLE public.hosting_subscriptions ADD COLUMN IF NOT EXISTS amount_paise integer';
END $$;

-- ── renewal_payment_links match keys ─────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.renewal_payment_links') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'ALTER TABLE public.renewal_payment_links ADD COLUMN IF NOT EXISTS reference_id text';
  EXECUTE 'ALTER TABLE public.renewal_payment_links ADD COLUMN IF NOT EXISTS razorpay_order_id text';
  EXECUTE 'ALTER TABLE public.renewal_payment_links ADD COLUMN IF NOT EXISTS razorpay_payment_id text';
  EXECUTE 'CREATE INDEX IF NOT EXISTS renewal_payment_links_rzp_link_idx ON public.renewal_payment_links (razorpay_payment_link_id)';
  EXECUTE 'CREATE INDEX IF NOT EXISTS renewal_payment_links_reference_idx ON public.renewal_payment_links (reference_id)';
END $$;

-- ── VaultVDR share NDA + redeem support ──────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.vdr_share_links') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'ALTER TABLE public.vdr_share_links ADD COLUMN IF NOT EXISTS nda_accepted_at timestamptz';
  EXECUTE 'ALTER TABLE public.vdr_share_links ADD COLUMN IF NOT EXISTS revoked_at timestamptz';
END $$;
