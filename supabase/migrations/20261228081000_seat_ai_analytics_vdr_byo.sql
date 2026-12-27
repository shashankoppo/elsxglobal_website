-- Company seats: AI keys, analytics sites, VaultVDR rooms, BYO service insert, billing transactions.

DROP POLICY IF EXISTS "Users can manage own api_keys" ON public.api_keys;
DROP POLICY IF EXISTS "api_keys_select_seat" ON public.api_keys;
CREATE POLICY "api_keys_select_seat" ON public.api_keys
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );
DROP POLICY IF EXISTS "api_keys_write_seat" ON public.api_keys;
CREATE POLICY "api_keys_write_seat" ON public.api_keys
  FOR ALL TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "analytics_sites_owner_select" ON public.analytics_sites;
CREATE POLICY "analytics_sites_owner_select" ON public.analytics_sites
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR (auth.jwt() -> 'app_metadata' ->> 'reseller_id') IS NOT NULL
       AND reseller_id::text = (auth.jwt() -> 'app_metadata' ->> 'reseller_id')
  );
DROP POLICY IF EXISTS "analytics_sites_owner_insert" ON public.analytics_sites;
CREATE POLICY "analytics_sites_owner_insert" ON public.analytics_sites
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );
DROP POLICY IF EXISTS "analytics_sites_owner_update" ON public.analytics_sites;
CREATE POLICY "analytics_sites_owner_update" ON public.analytics_sites
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );
DROP POLICY IF EXISTS "analytics_sites_owner_delete" ON public.analytics_sites;
CREATE POLICY "analytics_sites_owner_delete" ON public.analytics_sites
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

DROP POLICY IF EXISTS vdr_rooms_owner ON public.vdr_rooms;
CREATE POLICY vdr_rooms_owner
  ON public.vdr_rooms
  FOR SELECT
  TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR public.is_active_customer_seat(owner_user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );
DROP POLICY IF EXISTS vdr_rooms_write_seat ON public.vdr_rooms;
CREATE POLICY vdr_rooms_write_seat
  ON public.vdr_rooms
  FOR ALL
  TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR public.is_active_customer_seat(owner_user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    owner_user_id = auth.uid()
    OR public.is_active_customer_seat(owner_user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS vdr_documents_owner ON public.vdr_documents;
CREATE POLICY vdr_documents_owner
  ON public.vdr_documents
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.vdr_rooms r
      WHERE r.id = room_id
        AND (
          r.owner_user_id = auth.uid()
          OR public.is_active_customer_seat(r.owner_user_id::text, ARRAY['operator', 'billing', 'viewer'])
        )
    )
  );
DROP POLICY IF EXISTS vdr_documents_write_seat ON public.vdr_documents;
CREATE POLICY vdr_documents_write_seat
  ON public.vdr_documents
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.vdr_rooms r
      WHERE r.id = room_id
        AND (
          r.owner_user_id = auth.uid()
          OR public.is_active_customer_seat(r.owner_user_id::text, ARRAY['operator'])
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.vdr_rooms r
      WHERE r.id = room_id
        AND (
          r.owner_user_id = auth.uid()
          OR public.is_active_customer_seat(r.owner_user_id::text, ARRAY['operator'])
        )
    )
  );

DROP POLICY IF EXISTS vdr_share_links_owner ON public.vdr_share_links;
CREATE POLICY vdr_share_links_owner
  ON public.vdr_share_links
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.vdr_rooms r
      WHERE r.id = room_id
        AND (
          r.owner_user_id = auth.uid()
          OR public.is_active_customer_seat(r.owner_user_id::text, ARRAY['operator'])
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.vdr_rooms r
      WHERE r.id = room_id
        AND (
          r.owner_user_id = auth.uid()
          OR public.is_active_customer_seat(r.owner_user_id::text, ARRAY['operator'])
        )
    )
  );

DROP POLICY IF EXISTS "insert_own_hosting_services" ON public.hosting_services;
CREATE POLICY "insert_own_hosting_services" ON public.hosting_services
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "owner_insert_transactions" ON public.transactions;
CREATE POLICY "owner_insert_transactions" ON public.transactions
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['billing', 'operator'])
  );
DROP POLICY IF EXISTS "owner_read_transactions" ON public.transactions;
CREATE POLICY "owner_read_transactions" ON public.transactions
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['billing', 'operator', 'viewer'])
  );

GRANT SELECT, INSERT, UPDATE ON TABLE public.api_keys TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.analytics_sites TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vdr_rooms TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vdr_documents TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vdr_share_links TO authenticated;
GRANT SELECT, INSERT ON TABLE public.hosting_services TO authenticated;
GRANT SELECT, INSERT ON TABLE public.transactions TO authenticated;

NOTIFY pgrst, 'reload schema';
