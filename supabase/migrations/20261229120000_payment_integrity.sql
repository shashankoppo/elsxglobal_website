-- Lock customer writes on order money fields. Manual proof may still move
-- status to pending_verification. Service-role fulfillment is unchanged.
-- Also allow cancelled collection links and retry unfinished webhook events.

ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS payment_proof_url text;

CREATE OR REPLACE FUNCTION public.guard_hosting_order_customer_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'authenticated' THEN
    IF NEW.total IS DISTINCT FROM OLD.total
      OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
      OR NEW.tax_amount IS DISTINCT FROM OLD.tax_amount
      OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
      OR NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.notes IS DISTINCT FROM OLD.notes
      OR NEW.plan_id IS DISTINCT FROM OLD.plan_id
      OR NEW.currency IS DISTINCT FROM OLD.currency
      OR NEW.razorpay_order_id IS DISTINCT FROM OLD.razorpay_order_id
    THEN
      RAISE EXCEPTION 'order money fields are locked';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status
      AND NEW.status NOT IN ('pending_verification', 'cancelled')
    THEN
      RAISE EXCEPTION 'customers may only submit payment proof or cancel an unpaid order';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS hosting_orders_customer_update_guard ON public.hosting_orders;
CREATE TRIGGER hosting_orders_customer_update_guard
  BEFORE UPDATE ON public.hosting_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_hosting_order_customer_update();

DO $$
BEGIN
  IF to_regclass('public.renewal_payment_links') IS NULL THEN
    RETURN;
  END IF;
  ALTER TABLE public.renewal_payment_links DROP CONSTRAINT IF EXISTS renewal_payment_links_status_chk;
  ALTER TABLE public.renewal_payment_links
    ADD CONSTRAINT renewal_payment_links_status_chk
    CHECK (status IN ('created', 'sent', 'paid', 'expired', 'failed', 'cancelled'));
END $$;

NOTIFY pgrst, 'reload schema';
