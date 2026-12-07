-- P0: claim_order_for_fulfillment must accept checkout's unpaid status.
-- Checkout creates orders as status='pending_payment'; claim previously only
-- matched ('pending','processing'), so Razorpay verify/webhook could never fulfill.
-- Also widen RLS update gate so customers can still cancel/edit unpaid carts.

CREATE OR REPLACE FUNCTION public.claim_order_for_fulfillment(p_order_id UUID)
RETURNS public.hosting_orders
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_order public.hosting_orders;
BEGIN
  UPDATE public.hosting_orders
  SET
    status         = 'provisioning',
    payment_status = 'paid',
    updated_at     = now()
  WHERE id = p_order_id
    AND status IN ('pending', 'pending_payment', 'processing')
  RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

GRANT EXECUTE ON FUNCTION public.claim_order_for_fulfillment TO service_role, authenticated;

DROP POLICY IF EXISTS "update_own_hosting_orders" ON public.hosting_orders;
CREATE POLICY "update_own_hosting_orders" ON public.hosting_orders FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id AND status IN ('pending', 'pending_payment'))
  WITH CHECK (
    auth.uid() = user_id
    AND status IN ('pending', 'pending_payment', 'cancelled')
  );
