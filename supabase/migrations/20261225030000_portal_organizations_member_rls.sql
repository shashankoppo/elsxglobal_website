-- Portal organizations use the signed-in client. Member reads already have
-- SELECT policies; this adds write policies, recursion-safe membership helpers,
-- and org-scoped order/usage reads so RLS can enforce agency IAM.

CREATE OR REPLACE FUNCTION public.is_active_org_member(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members m
    WHERE m.org_id = p_org_id
      AND m.user_id = auth.uid()
      AND m.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(p_org_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members m
    WHERE m.org_id = p_org_id
      AND m.user_id = auth.uid()
      AND m.status = 'active'
      AND m.role = ANY (p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.has_org_role_for_entity(p_entity_id text, p_roles text[])
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_entity_id IS NULL
     OR p_entity_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN false;
  END IF;
  RETURN public.has_org_role(p_entity_id::uuid, p_roles);
END;
$$;

REVOKE ALL ON FUNCTION public.is_active_org_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_org_role(uuid, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_org_role_for_entity(text, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_org_member(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_org_role(uuid, text[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_org_role_for_entity(text, text[]) TO authenticated, service_role;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "orgs_select_member" ON public.organizations;
CREATE POLICY "orgs_select_member" ON public.organizations
  FOR SELECT TO authenticated
  USING (
    created_by = auth.uid()
    OR public.is_active_org_member(id)
  );

DROP POLICY IF EXISTS "orgs_insert_creator" ON public.organizations;
CREATE POLICY "orgs_insert_creator" ON public.organizations
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "org_members_select_own_org" ON public.organization_members;
CREATE POLICY "org_members_select_own_org" ON public.organization_members
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_org_member(org_id)
  );

DROP POLICY IF EXISTS "org_members_insert_iam" ON public.organization_members;
CREATE POLICY "org_members_insert_iam" ON public.organization_members
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      user_id = auth.uid()
      AND role = 'owner'
      AND status = 'active'
      AND EXISTS (
        SELECT 1 FROM public.organizations o
        WHERE o.id = org_id
          AND o.created_by = auth.uid()
      )
    )
    OR (
      invited_by = auth.uid()
      AND public.has_org_role(org_id, ARRAY['owner', 'operator', 'billing'])
      AND role IN ('owner', 'operator', 'billing', 'viewer')
    )
  );

DROP POLICY IF EXISTS "org_members_update_iam" ON public.organization_members;
CREATE POLICY "org_members_update_iam" ON public.organization_members
  FOR UPDATE TO authenticated
  USING (
    public.has_org_role(org_id, ARRAY['owner'])
    OR public.has_org_role(org_id, ARRAY['owner', 'operator', 'billing'])
  )
  WITH CHECK (
    public.has_org_role(org_id, ARRAY['owner'])
    OR public.has_org_role(org_id, ARRAY['owner', 'operator', 'billing'])
  );

GRANT SELECT, INSERT, UPDATE ON TABLE public.organizations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.organization_members TO authenticated;
GRANT ALL ON TABLE public.organizations TO postgres, service_role, authenticator;
GRANT ALL ON TABLE public.organization_members TO postgres, service_role, authenticator;

ALTER TABLE public.org_usage_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_budget_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_org_budgets_member" ON public.org_usage_budgets;
CREATE POLICY "select_org_budgets_member" ON public.org_usage_budgets
  FOR SELECT TO authenticated
  USING (public.is_active_org_member(org_id));

DROP POLICY IF EXISTS "write_org_budgets_manager" ON public.org_usage_budgets;
CREATE POLICY "write_org_budgets_manager" ON public.org_usage_budgets
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(org_id, ARRAY['owner', 'operator', 'billing']));

DROP POLICY IF EXISTS "update_org_budgets_manager" ON public.org_usage_budgets;
CREATE POLICY "update_org_budgets_manager" ON public.org_usage_budgets
  FOR UPDATE TO authenticated
  USING (public.has_org_role(org_id, ARRAY['owner', 'operator', 'billing']))
  WITH CHECK (public.has_org_role(org_id, ARRAY['owner', 'operator', 'billing']));

DROP POLICY IF EXISTS "select_org_budget_alerts_member" ON public.org_budget_alerts;
CREATE POLICY "select_org_budget_alerts_member" ON public.org_budget_alerts
  FOR SELECT TO authenticated
  USING (public.is_active_org_member(org_id));

GRANT SELECT, INSERT, UPDATE ON TABLE public.org_usage_budgets TO authenticated;
GRANT SELECT ON TABLE public.org_budget_alerts TO authenticated;
GRANT ALL ON TABLE public.org_usage_budgets TO postgres, service_role, authenticator;
GRANT ALL ON TABLE public.org_budget_alerts TO postgres, service_role, authenticator;

-- Mirror organization IAM bindings without opening customer-seat writes.
DROP POLICY IF EXISTS "iam_bindings_org_insert" ON public.iam_bindings;
CREATE POLICY "iam_bindings_org_insert" ON public.iam_bindings
  FOR INSERT TO authenticated
  WITH CHECK (
    entity_type = 'organization'
    AND (
      (
        user_id = auth.uid()
        AND role = 'owner'
        AND EXISTS (
          SELECT 1 FROM public.organizations o
          WHERE o.id::text = entity_id
            AND o.created_by = auth.uid()
        )
      )
      OR public.has_org_role_for_entity(entity_id, ARRAY['owner', 'operator', 'billing'])
    )
  );

DROP POLICY IF EXISTS "iam_bindings_org_update" ON public.iam_bindings;
CREATE POLICY "iam_bindings_org_update" ON public.iam_bindings
  FOR UPDATE TO authenticated
  USING (
    entity_type = 'organization'
    AND public.has_org_role_for_entity(entity_id, ARRAY['owner', 'operator', 'billing'])
  )
  WITH CHECK (
    entity_type = 'organization'
    AND public.has_org_role_for_entity(entity_id, ARRAY['owner', 'operator', 'billing'])
  );

DROP POLICY IF EXISTS "iam_bindings_org_delete" ON public.iam_bindings;
CREATE POLICY "iam_bindings_org_delete" ON public.iam_bindings
  FOR DELETE TO authenticated
  USING (
    entity_type = 'organization'
    AND public.has_org_role_for_entity(entity_id, ARRAY['owner'])
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.iam_bindings TO authenticated;

-- Restore org-member order reads so budget usage can attribute org orders.
-- Keep buyer id/email matching from 20261211120000.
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
  );

GRANT SELECT ON TABLE public.hosting_orders TO authenticated;

CREATE OR REPLACE FUNCTION public.org_month_usage_paise(
  p_org_id uuid,
  p_start timestamptz,
  p_end timestamptz
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sum integer;
BEGIN
  IF p_org_id IS NULL THEN
    RETURN 0;
  END IF;
  IF coalesce(auth.role(), auth.jwt() ->> 'role', '') IS DISTINCT FROM 'service_role'
     AND NOT public.is_active_org_member(p_org_id) THEN
    RETURN 0;
  END IF;

  SELECT COALESCE(SUM(u.amount_paise), 0)::integer
    INTO v_sum
  FROM public.usage_records u
  WHERE u.created_at >= p_start
    AND u.created_at < p_end
    AND EXISTS (
      SELECT 1
      FROM public.hosting_orders o
      WHERE o.org_id = p_org_id
        AND o.user_id = u.user_id
    );

  RETURN COALESCE(v_sum, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.org_month_usage_paise(uuid, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.org_month_usage_paise(uuid, timestamptz, timestamptz)
  TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
