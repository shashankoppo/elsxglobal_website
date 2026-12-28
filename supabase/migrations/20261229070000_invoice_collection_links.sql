-- Invoice collection links may target usage invoices and failed orders
-- without a hosting service. service_id stays required only for renewals.

DO $$
BEGIN
  IF to_regclass('public.renewal_payment_links') IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'renewal_payment_links'
      AND column_name = 'service_id'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE public.renewal_payment_links ALTER COLUMN service_id DROP NOT NULL;
  END IF;

  EXECUTE 'ALTER TABLE public.renewal_payment_links ADD COLUMN IF NOT EXISTS order_id uuid';
  EXECUTE 'ALTER TABLE public.renewal_payment_links ADD COLUMN IF NOT EXISTS kind text';
  EXECUTE 'CREATE INDEX IF NOT EXISTS renewal_payment_links_invoice_idx ON public.renewal_payment_links (invoice_id, created_at DESC)';
  EXECUTE 'CREATE INDEX IF NOT EXISTS renewal_payment_links_order_idx ON public.renewal_payment_links (order_id, created_at DESC)';
END $$;

-- Failed Razorpay checkouts must be claimable after the customer pays a retry link.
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
        AND status IN ('pending', 'pending_payment', 'pending_verification', 'processing', 'paid', 'payment_failed')
      RETURNING * INTO v_order;
      RETURN v_order;
    END;
    $body$;
  $fn$;

  EXECUTE 'REVOKE ALL ON FUNCTION public.claim_order_for_fulfillment(UUID) FROM PUBLIC';
  EXECUTE 'REVOKE ALL ON FUNCTION public.claim_order_for_fulfillment(UUID) FROM authenticated';
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.claim_order_for_fulfillment(UUID) TO service_role';
END $$;
