-- Whole-repo desk access: credit-note seats, org invoices, billing seats,
-- deal-room staff-only documents, and invitee file reads.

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
    )
  );

DROP POLICY IF EXISTS deal_room_docs_select ON public.deal_room_documents;
CREATE POLICY deal_room_docs_select ON public.deal_room_documents
  FOR SELECT TO authenticated
  USING (
    room_id IN (SELECT id FROM public.deal_rooms WHERE owner_user_id = auth.uid())
    OR visibility = 'public_claims'
    OR (
      visibility <> 'staff_only'
      AND room_id IN (
        SELECT room_id FROM public.deal_room_participants
        WHERE user_id = auth.uid() AND invite_status = 'accepted'
      )
    )
    OR (
      visibility = 'staff_only'
      AND room_id IN (
        SELECT room_id FROM public.deal_room_participants
        WHERE user_id = auth.uid()
          AND invite_status = 'accepted'
          AND role IN ('staff', 'owner')
      )
    )
  );

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    DROP POLICY IF EXISTS "deal_room_docs_participant_select" ON storage.objects;
    CREATE POLICY "deal_room_docs_participant_select" ON storage.objects
      FOR SELECT TO authenticated
      USING (
        bucket_id = 'vaulthost-objects'
        AND split_part(name, '/', 2) = 'deal-room-docs'
        AND EXISTS (
          SELECT 1
          FROM public.deal_rooms r
          WHERE r.owner_user_id::text = split_part(storage.objects.name, '/', 1)
            AND r.id::text = split_part(storage.objects.name, '/', 3)
            AND (
              r.owner_user_id = auth.uid()
              OR EXISTS (
                SELECT 1 FROM public.deal_room_participants p
                WHERE p.room_id = r.id
                  AND p.invite_status = 'accepted'
                  AND (p.user_id = auth.uid() OR lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
              )
            )
        )
      );
  END IF;
END $$;

DROP POLICY IF EXISTS "orgs_select_pending_invitee" ON public.organizations;
CREATE POLICY "orgs_select_pending_invitee" ON public.organizations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.org_id = organizations.id
        AND m.user_id = auth.uid()
        AND m.status = 'pending'
    )
  );

DROP POLICY IF EXISTS "org_members_accept_self" ON public.organization_members;
CREATE POLICY "org_members_accept_self" ON public.organization_members
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status = 'pending')
  WITH CHECK (user_id = auth.uid() AND status IN ('active', 'declined'));

CREATE OR REPLACE FUNCTION public.protect_org_invite_self_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.user_id = auth.uid() AND OLD.status = 'pending' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.org_id IS DISTINCT FROM OLD.org_id
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.status NOT IN ('active', 'declined') THEN
      RAISE EXCEPTION 'Invitee can only accept or decline a pending organization invite';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS org_members_protect_invite_self ON public.organization_members;
CREATE TRIGGER org_members_protect_invite_self
  BEFORE UPDATE ON public.organization_members
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_org_invite_self_update();

DROP POLICY IF EXISTS "org_members_leave_self" ON public.organization_members;
CREATE POLICY "org_members_leave_self" ON public.organization_members
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status = 'active')
  WITH CHECK (user_id = auth.uid() AND status = 'removed');

DROP POLICY IF EXISTS "orgs_update_owner" ON public.organizations;
CREATE POLICY "orgs_update_owner" ON public.organizations
  FOR UPDATE TO authenticated
  USING (public.has_org_role(id, ARRAY['owner']))
  WITH CHECK (public.has_org_role(id, ARRAY['owner']));

GRANT SELECT ON TABLE public.credit_notes TO authenticated;
GRANT SELECT ON TABLE public.hosting_invoices TO authenticated;
GRANT SELECT ON TABLE public.hosting_subscriptions TO authenticated;
GRANT SELECT ON TABLE public.usage_records TO authenticated;
GRANT SELECT ON TABLE public.deal_room_documents TO authenticated;

NOTIFY pgrst, 'reload schema';
