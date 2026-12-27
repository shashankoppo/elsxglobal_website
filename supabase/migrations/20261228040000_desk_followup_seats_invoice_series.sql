-- Company seat invites stay pending until the invitee accepts.
-- Invoice series is persisted and allocated atomically.
-- Pending seats do not grant account access.

ALTER TABLE public.iam_bindings
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

UPDATE public.iam_bindings
SET status = 'active'
WHERE status IS NULL OR status = '';

CREATE TABLE IF NOT EXISTS public.invoice_series (
  id TEXT PRIMARY KEY DEFAULT 'default',
  prefix TEXT NOT NULL DEFAULT 'VH',
  fy TEXT NOT NULL DEFAULT '2026-27',
  next_seq INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.invoice_series (id, prefix, fy, next_seq)
VALUES ('default', 'VH', '2026-27', 1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.invoice_series ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.current_invoice_fy()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN EXTRACT(MONTH FROM (now() AT TIME ZONE 'Asia/Kolkata')) >= 4
      THEN to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY') || '-' || right((EXTRACT(YEAR FROM (now() AT TIME ZONE 'Asia/Kolkata'))::int + 1)::text, 2)
    ELSE to_char((now() AT TIME ZONE 'Asia/Kolkata') - interval '1 year', 'YYYY') || '-' || right(to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY'), 2)
  END;
$$;

CREATE OR REPLACE FUNCTION public.next_invoice_number()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec public.invoice_series%ROWTYPE;
  fy_now TEXT;
  allocated INTEGER;
BEGIN
  fy_now := public.current_invoice_fy();
  INSERT INTO public.invoice_series (id, prefix, fy, next_seq)
  VALUES ('default', 'VH', fy_now, 1)
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.invoice_series
  SET
    next_seq = CASE WHEN fy = fy_now THEN next_seq + 1 ELSE 2 END,
    fy = fy_now,
    updated_at = now()
  WHERE id = 'default'
  RETURNING * INTO rec;

  allocated := CASE WHEN rec.next_seq = 2 AND rec.fy = fy_now THEN 1 ELSE rec.next_seq - 1 END;
  RETURN rec.prefix || '/' || rec.fy || '/' || lpad(allocated::text, 4, '0');
END;
$$;

REVOKE ALL ON FUNCTION public.next_invoice_number() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.next_invoice_number() TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.invoice_series TO service_role;

DROP POLICY IF EXISTS "iam_bindings_invitee_update_pending" ON public.iam_bindings;
CREATE POLICY "iam_bindings_invitee_update_pending" ON public.iam_bindings
  FOR UPDATE TO authenticated
  USING (
    entity_type = 'customer'
    AND user_id = auth.uid()
    AND status = 'pending'
  )
  WITH CHECK (
    entity_type = 'customer'
    AND user_id = auth.uid()
    AND status IN ('active', 'declined')
  );

DROP POLICY IF EXISTS "select_own_hosting_services" ON public.hosting_services;
CREATE POLICY "select_own_hosting_services" ON public.hosting_services
  FOR SELECT TO authenticated
  USING (
    user_id::text = auth.uid()::text
    OR (
      org_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.org_id = hosting_services.org_id
          AND m.user_id = auth.uid()
          AND m.status = 'active'
      )
    )
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_services.user_id::text
        AND COALESCE(b.status, 'active') = 'active'
    )
  );

DROP POLICY IF EXISTS "update_own_hosting_services" ON public.hosting_services;
CREATE POLICY "update_own_hosting_services" ON public.hosting_services
  FOR UPDATE TO authenticated
  USING (
    user_id::text = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.role = 'operator'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_services.user_id::text
        AND COALESCE(b.status, 'active') = 'active'
    )
    OR (
      org_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.org_id = hosting_services.org_id
          AND m.user_id = auth.uid()
          AND m.status = 'active'
          AND m.role IN ('owner', 'operator')
      )
    )
  )
  WITH CHECK (
    user_id::text = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.role = 'operator'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_services.user_id::text
        AND COALESCE(b.status, 'active') = 'active'
    )
    OR (
      org_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.org_id = hosting_services.org_id
          AND m.user_id = auth.uid()
          AND m.status = 'active'
          AND m.role IN ('owner', 'operator')
      )
    )
  );

DROP POLICY IF EXISTS "select_own_hosting_orders" ON public.hosting_orders;
CREATE POLICY "select_own_hosting_orders" ON public.hosting_orders
  FOR SELECT TO authenticated
  USING (
    user_id::text = auth.uid()::text
    OR lower(coalesce(user_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
    OR (
      org_id IS NOT NULL
      AND public.is_active_org_member(org_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_orders.user_id::text
        AND b.role IN ('operator', 'billing', 'viewer')
        AND COALESCE(b.status, 'active') = 'active'
    )
  );

DROP POLICY IF EXISTS "select_own_hosting_invoices" ON public.hosting_invoices;
CREATE POLICY "select_own_hosting_invoices" ON public.hosting_invoices
  FOR SELECT TO authenticated
  USING (
    user_id::text = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_invoices.user_id::text
        AND b.role IN ('billing', 'viewer', 'operator')
        AND COALESCE(b.status, 'active') = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.hosting_orders o
      WHERE o.id = hosting_invoices.order_id
        AND o.org_id IS NOT NULL
        AND public.is_active_org_member(o.org_id)
    )
  );

DROP POLICY IF EXISTS "select_own_hosting_subscriptions" ON public.hosting_subscriptions;
CREATE POLICY "select_own_hosting_subscriptions" ON public.hosting_subscriptions
  FOR SELECT TO authenticated
  USING (
    user_id::text = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_subscriptions.user_id::text
        AND b.role IN ('billing', 'viewer', 'operator')
        AND COALESCE(b.status, 'active') = 'active'
    )
  );

DROP POLICY IF EXISTS "credit_notes_select_own" ON public.credit_notes;
CREATE POLICY "credit_notes_select_own" ON public.credit_notes
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = credit_notes.user_id::text
        AND b.role IN ('billing', 'viewer', 'operator')
        AND COALESCE(b.status, 'active') = 'active'
    )
  );

DROP POLICY IF EXISTS "usage_records_select_policy" ON public.usage_records;
DROP POLICY IF EXISTS "select_own_usage_records" ON public.usage_records;
CREATE POLICY "select_own_usage_records" ON public.usage_records
  FOR SELECT TO authenticated
  USING (
    user_id::text = auth.uid()::text
    OR public.is_admin_user(auth.uid())
    OR public.is_reseller_for_customer(auth.uid(), user_id)
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = usage_records.user_id::text
        AND b.role IN ('billing', 'viewer', 'operator')
        AND COALESCE(b.status, 'active') = 'active'
    )
  );

DROP POLICY IF EXISTS "update_own_hosting_subscriptions" ON public.hosting_subscriptions;
CREATE POLICY "update_own_hosting_subscriptions" ON public.hosting_subscriptions
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_subscriptions.user_id::text
        AND b.role = 'billing'
        AND COALESCE(b.status, 'active') = 'active'
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_subscriptions.user_id::text
        AND b.role = 'billing'
        AND COALESCE(b.status, 'active') = 'active'
    )
  );

DROP POLICY IF EXISTS "select_own_support_tickets" ON public.support_tickets;
CREATE POLICY "select_own_support_tickets" ON public.support_tickets
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = support_tickets.user_id::text
        AND b.role IN ('operator', 'billing', 'viewer')
        AND COALESCE(b.status, 'active') = 'active'
    )
  );

DROP POLICY IF EXISTS "select_own_ticket_replies" ON public.ticket_replies;
CREATE POLICY "select_own_ticket_replies" ON public.ticket_replies
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_replies.ticket_id
        AND (
          t.user_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.iam_bindings b
            WHERE b.entity_type = 'customer'
              AND b.user_id = auth.uid()
              AND b.entity_id = t.user_id::text
              AND COALESCE(b.status, 'active') = 'active'
          )
        )
    )
  );

NOTIFY pgrst, 'reload schema';
