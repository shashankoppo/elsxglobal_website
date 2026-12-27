-- Company seats can read owner's cloud inventory.
-- Operator seats may mutate owner's cloud inventory.
-- Partner work items can be deleted by the owning partner.

CREATE OR REPLACE FUNCTION public.is_active_customer_seat(owner_id TEXT, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.iam_bindings b
    WHERE b.entity_type = 'customer'
      AND b.user_id = auth.uid()
      AND b.entity_id = owner_id
      AND b.role = ANY (allowed_roles)
      AND COALESCE(b.status, 'active') = 'active'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_active_customer_seat(TEXT, TEXT[]) TO authenticated;

-- Storage buckets
DROP POLICY IF EXISTS "Tenants manage own storage_buckets" ON public.cloud_storage_buckets;
DROP POLICY IF EXISTS "storage_buckets_select_seat" ON public.cloud_storage_buckets;
CREATE POLICY "storage_buckets_select_seat" ON public.cloud_storage_buckets
  FOR SELECT TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "storage_buckets_write_seat" ON public.cloud_storage_buckets;
CREATE POLICY "storage_buckets_write_seat" ON public.cloud_storage_buckets
  FOR ALL TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  )
  WITH CHECK (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  );

-- Storage objects
DROP POLICY IF EXISTS "Tenants manage own storage_objects" ON public.cloud_storage_objects;
DROP POLICY IF EXISTS "storage_objects_select_seat" ON public.cloud_storage_objects;
CREATE POLICY "storage_objects_select_seat" ON public.cloud_storage_objects
  FOR SELECT TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "storage_objects_write_seat" ON public.cloud_storage_objects;
CREATE POLICY "storage_objects_write_seat" ON public.cloud_storage_objects
  FOR ALL TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  )
  WITH CHECK (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  );

-- DNS zones
DROP POLICY IF EXISTS "Tenants manage own dns_zones" ON public.cloud_dns_zones;
DROP POLICY IF EXISTS "dns_zones_select_seat" ON public.cloud_dns_zones;
CREATE POLICY "dns_zones_select_seat" ON public.cloud_dns_zones
  FOR SELECT TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "dns_zones_write_seat" ON public.cloud_dns_zones;
CREATE POLICY "dns_zones_write_seat" ON public.cloud_dns_zones
  FOR ALL TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  )
  WITH CHECK (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  );

-- DNS records
DROP POLICY IF EXISTS "Tenants manage own dns_records" ON public.cloud_dns_records;
DROP POLICY IF EXISTS "dns_records_select_seat" ON public.cloud_dns_records;
CREATE POLICY "dns_records_select_seat" ON public.cloud_dns_records
  FOR SELECT TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "dns_records_write_seat" ON public.cloud_dns_records;
CREATE POLICY "dns_records_write_seat" ON public.cloud_dns_records
  FOR ALL TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  )
  WITH CHECK (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  );

-- Workers
DROP POLICY IF EXISTS "Tenants manage own workers" ON public.cloud_workers;
DROP POLICY IF EXISTS "workers_select_seat" ON public.cloud_workers;
CREATE POLICY "workers_select_seat" ON public.cloud_workers
  FOR SELECT TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "workers_write_seat" ON public.cloud_workers;
CREATE POLICY "workers_write_seat" ON public.cloud_workers
  FOR ALL TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  )
  WITH CHECK (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "Tenants read own worker_logs" ON public.cloud_worker_logs;
CREATE POLICY "Tenants read own worker_logs" ON public.cloud_worker_logs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.cloud_workers w
      WHERE w.id = cloud_worker_logs.worker_id
        AND (
          w.tenant_id = auth.uid()::text
          OR public.is_active_customer_seat(w.tenant_id, ARRAY['operator', 'billing', 'viewer'])
        )
    )
  );

-- Managed databases
DROP POLICY IF EXISTS "cloud_db_select_own" ON public.cloud_databases;
CREATE POLICY "cloud_db_select_own" ON public.cloud_databases
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "cloud_db_insert_own" ON public.cloud_databases;
CREATE POLICY "cloud_db_insert_own" ON public.cloud_databases
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "cloud_db_update_own" ON public.cloud_databases;
CREATE POLICY "cloud_db_update_own" ON public.cloud_databases
  FOR UPDATE TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "cloud_db_delete_own" ON public.cloud_databases;
CREATE POLICY "cloud_db_delete_own" ON public.cloud_databases
  FOR DELETE TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

-- Containers
DROP POLICY IF EXISTS "Users can manage own cloud_containers" ON public.cloud_containers;
DROP POLICY IF EXISTS "containers_select_seat" ON public.cloud_containers;
CREATE POLICY "containers_select_seat" ON public.cloud_containers
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "containers_write_seat" ON public.cloud_containers;
CREATE POLICY "containers_write_seat" ON public.cloud_containers
  FOR ALL TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "Users can manage own cloud_container_workloads" ON public.cloud_container_workloads;
DROP POLICY IF EXISTS "container_workloads_select_seat" ON public.cloud_container_workloads;
CREATE POLICY "container_workloads_select_seat" ON public.cloud_container_workloads
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "container_workloads_write_seat" ON public.cloud_container_workloads;
CREATE POLICY "container_workloads_write_seat" ON public.cloud_container_workloads
  FOR ALL TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

-- AI gateway inventory
DROP POLICY IF EXISTS "Tenants manage own ai_providers" ON public.cloud_ai_providers;
DROP POLICY IF EXISTS "ai_providers_select_seat" ON public.cloud_ai_providers;
CREATE POLICY "ai_providers_select_seat" ON public.cloud_ai_providers
  FOR SELECT TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "ai_providers_write_seat" ON public.cloud_ai_providers;
CREATE POLICY "ai_providers_write_seat" ON public.cloud_ai_providers
  FOR ALL TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  )
  WITH CHECK (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  );

-- Partner ops delete
DROP POLICY IF EXISTS "partner_ops_items_own_delete" ON public.partner_ops_items;
CREATE POLICY "partner_ops_items_own_delete" ON public.partner_ops_items
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

GRANT DELETE ON TABLE public.partner_ops_items TO authenticated;

-- Analytics site delete for owners (events cascade)
DROP POLICY IF EXISTS "analytics_sites_owner_delete" ON public.analytics_sites;
CREATE POLICY "analytics_sites_owner_delete" ON public.analytics_sites
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );
GRANT DELETE ON TABLE public.analytics_sites TO authenticated;

-- Remaining inventory desks: queues, KV, tunnels, pages, CDN, WAF, firewall rules
DROP POLICY IF EXISTS "Users can manage own cloud_queues" ON public.cloud_queues;
DROP POLICY IF EXISTS "queues_select_seat" ON public.cloud_queues;
CREATE POLICY "queues_select_seat" ON public.cloud_queues
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );
DROP POLICY IF EXISTS "queues_write_seat" ON public.cloud_queues;
CREATE POLICY "queues_write_seat" ON public.cloud_queues
  FOR ALL TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "Users can manage own cloud_kv_namespaces" ON public.cloud_kv_namespaces;
DROP POLICY IF EXISTS "kv_namespaces_select_seat" ON public.cloud_kv_namespaces;
CREATE POLICY "kv_namespaces_select_seat" ON public.cloud_kv_namespaces
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );
DROP POLICY IF EXISTS "kv_namespaces_write_seat" ON public.cloud_kv_namespaces;
CREATE POLICY "kv_namespaces_write_seat" ON public.cloud_kv_namespaces
  FOR ALL TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "Users can manage own cloud_kv_entries" ON public.cloud_kv_entries;
DROP POLICY IF EXISTS "kv_entries_select_seat" ON public.cloud_kv_entries;
CREATE POLICY "kv_entries_select_seat" ON public.cloud_kv_entries
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
    OR EXISTS (
      SELECT 1 FROM public.cloud_kv_namespaces n
      WHERE n.id = cloud_kv_entries.namespace_id
        AND (
          n.user_id = auth.uid()
          OR public.is_active_customer_seat(n.user_id::text, ARRAY['operator', 'billing', 'viewer'])
        )
    )
  );
DROP POLICY IF EXISTS "kv_entries_write_seat" ON public.cloud_kv_entries;
CREATE POLICY "kv_entries_write_seat" ON public.cloud_kv_entries
  FOR ALL TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
    OR EXISTS (
      SELECT 1 FROM public.cloud_kv_namespaces n
      WHERE n.id = cloud_kv_entries.namespace_id
        AND (
          n.user_id = auth.uid()
          OR public.is_active_customer_seat(n.user_id::text, ARRAY['operator'])
        )
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
    OR EXISTS (
      SELECT 1 FROM public.cloud_kv_namespaces n
      WHERE n.id = cloud_kv_entries.namespace_id
        AND (
          n.user_id = auth.uid()
          OR public.is_active_customer_seat(n.user_id::text, ARRAY['operator'])
        )
    )
  );

DROP POLICY IF EXISTS "Users can manage own cloud_tunnels" ON public.cloud_tunnels;
DROP POLICY IF EXISTS "tunnels_select_seat" ON public.cloud_tunnels;
CREATE POLICY "tunnels_select_seat" ON public.cloud_tunnels
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );
DROP POLICY IF EXISTS "tunnels_write_seat" ON public.cloud_tunnels;
CREATE POLICY "tunnels_write_seat" ON public.cloud_tunnels
  FOR ALL TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "Users can manage own cloud_pages_projects" ON public.cloud_pages_projects;
DROP POLICY IF EXISTS "pages_select_seat" ON public.cloud_pages_projects;
CREATE POLICY "pages_select_seat" ON public.cloud_pages_projects
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );
DROP POLICY IF EXISTS "pages_write_seat" ON public.cloud_pages_projects;
CREATE POLICY "pages_write_seat" ON public.cloud_pages_projects
  FOR ALL TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "Users can manage own cloud_deployments" ON public.cloud_deployments;
DROP POLICY IF EXISTS "deployments_select_seat" ON public.cloud_deployments;
CREATE POLICY "deployments_select_seat" ON public.cloud_deployments
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );
DROP POLICY IF EXISTS "deployments_write_seat" ON public.cloud_deployments;
CREATE POLICY "deployments_write_seat" ON public.cloud_deployments
  FOR ALL TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS edge_cdn_own ON public.edge_cdn_policies;
DROP POLICY IF EXISTS "cdn_policies_select_seat" ON public.edge_cdn_policies;
CREATE POLICY "cdn_policies_select_seat" ON public.edge_cdn_policies
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );
DROP POLICY IF EXISTS "cdn_policies_write_seat" ON public.edge_cdn_policies;
CREATE POLICY "cdn_policies_write_seat" ON public.edge_cdn_policies
  FOR ALL TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS edge_waf_own ON public.edge_waf_policies;
DROP POLICY IF EXISTS "waf_policies_select_seat" ON public.edge_waf_policies;
CREATE POLICY "waf_policies_select_seat" ON public.edge_waf_policies
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );
DROP POLICY IF EXISTS "waf_policies_write_seat" ON public.edge_waf_policies;
CREATE POLICY "waf_policies_write_seat" ON public.edge_waf_policies
  FOR ALL TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "Tenants manage own security_rules" ON public.cloud_security_rules;
DROP POLICY IF EXISTS "security_rules_select_seat" ON public.cloud_security_rules;
CREATE POLICY "security_rules_select_seat" ON public.cloud_security_rules
  FOR SELECT TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator', 'billing', 'viewer'])
  );
DROP POLICY IF EXISTS "security_rules_write_seat" ON public.cloud_security_rules;
CREATE POLICY "security_rules_write_seat" ON public.cloud_security_rules
  FOR ALL TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  )
  WITH CHECK (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator'])
  );

DROP POLICY IF EXISTS onion_services_select_own ON public.onion_services;
CREATE POLICY onion_services_select_own ON public.onion_services
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS onion_services_insert_own ON public.onion_services;
CREATE POLICY onion_services_insert_own ON public.onion_services
  FOR INSERT TO authenticated
  WITH CHECK (
    onion_hostname IS NULL
    AND status = 'pending_manual'
    AND (
      user_id = auth.uid()
      OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
    )
  );

DROP POLICY IF EXISTS onion_services_update_own ON public.onion_services;
CREATE POLICY onion_services_update_own ON public.onion_services
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

ALTER TABLE public.cloud_attack_events ADD COLUMN IF NOT EXISTS tenant_id TEXT;
ALTER TABLE public.cloud_attack_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "attack_events_select_seat" ON public.cloud_attack_events;
CREATE POLICY "attack_events_select_seat" ON public.cloud_attack_events
  FOR SELECT TO authenticated
  USING (
    tenant_id = auth.uid()::text
    OR public.is_active_customer_seat(tenant_id, ARRAY['operator', 'billing', 'viewer'])
  );

NOTIFY pgrst, 'reload schema';
