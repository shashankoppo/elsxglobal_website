-- Platform sync: org-scoped RLS, support macros/CSAT, web-push subscriptions.
-- Idempotent.

-- ── Org-scoped order/service reads for agency members ────────────────────────
DROP POLICY IF EXISTS "select_own_hosting_services" ON public.hosting_services;
DROP POLICY IF EXISTS "Users can view own hosting services" ON public.hosting_services;
DROP POLICY IF EXISTS "services_select_own" ON public.hosting_services;
DROP POLICY IF EXISTS "services_select_own_or_org" ON public.hosting_services;
CREATE POLICY "select_own_hosting_services" ON public.hosting_services
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR (
      org_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.org_id = hosting_services.org_id
          AND m.user_id = auth.uid()
          AND m.status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS "select_own_hosting_orders" ON public.hosting_orders;
DROP POLICY IF EXISTS "Users can view own hosting orders" ON public.hosting_orders;
DROP POLICY IF EXISTS "orders_select_own" ON public.hosting_orders;
DROP POLICY IF EXISTS "orders_select_own_or_org" ON public.hosting_orders;
CREATE POLICY "select_own_hosting_orders" ON public.hosting_orders
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR (
      org_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.org_id = hosting_orders.org_id
          AND m.user_id = auth.uid()
          AND m.status = 'active'
      )
    )
  );

-- Keep next_renewal_at aligned when present (column may already exist from earlier work).
ALTER TABLE public.hosting_services
  ADD COLUMN IF NOT EXISTS next_renewal_at timestamptz;

-- Backfill: copy renewal_date → next_renewal_at where missing.
UPDATE public.hosting_services
SET next_renewal_at = renewal_date
WHERE next_renewal_at IS NULL AND renewal_date IS NOT NULL;

-- ── Support macros ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.support_macros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  category text,
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_macros_active ON public.support_macros (active, title);

ALTER TABLE public.support_macros ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "support_macros_service" ON public.support_macros;
CREATE POLICY "support_macros_service" ON public.support_macros
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

GRANT ALL ON TABLE public.support_macros TO service_role, postgres;

-- Seed a few ops macros (skip if any already exist).
INSERT INTO public.support_macros (title, body, category)
SELECT * FROM (VALUES
  (
    'Welcome / provisioning started',
    'Thanks for writing in. Your order is paid and our team is preparing access. You will see credentials in Portal → Services as soon as they are ready, and we will email you at the same time.',
    'provisioning'
  ),
  (
    'Credentials delivered',
    'Your service is ready. Open Portal → Services to view IP, username, SSH details, and Guacamole console link. Reply here if anything does not match what you expected.',
    'provisioning'
  ),
  (
    'Renewal reminder acknowledgement',
    'Thanks for confirming. Your renewal date is on file. If you need an invoice copy or want to change the plan before renewal, reply on this ticket and billing will follow up.',
    'billing'
  )
) AS v(title, body, category)
WHERE NOT EXISTS (SELECT 1 FROM public.support_macros LIMIT 1);

-- ── CSAT on tickets ──────────────────────────────────────────────────────────
ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS csat_score smallint,
  ADD COLUMN IF NOT EXISTS csat_comment text,
  ADD COLUMN IF NOT EXISTS csat_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS csat_requested_at timestamptz;

-- ── Web Push subscriptions ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subs_user ON public.push_subscriptions (user_id, active);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "push_subs_select_own" ON public.push_subscriptions;
CREATE POLICY "push_subs_select_own" ON public.push_subscriptions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "push_subs_insert_own" ON public.push_subscriptions;
CREATE POLICY "push_subs_insert_own" ON public.push_subscriptions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "push_subs_update_own" ON public.push_subscriptions;
CREATE POLICY "push_subs_update_own" ON public.push_subscriptions
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "push_subs_delete_own" ON public.push_subscriptions;
CREATE POLICY "push_subs_delete_own" ON public.push_subscriptions
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "push_subs_service" ON public.push_subscriptions;
CREATE POLICY "push_subs_service" ON public.push_subscriptions
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscriptions TO authenticated;
GRANT ALL ON TABLE public.push_subscriptions TO service_role, postgres;

-- Optional phone for SMS prefs (user_metadata remains editable; this is ops cache).
ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS phone_e164 text;

NOTIFY pgrst, 'reload schema';
