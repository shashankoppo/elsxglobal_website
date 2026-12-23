-- DNS console: tenants must create and manage their own zones.
-- Records already allowed tenant ALL; zones were SELECT-only, so portal
-- creates could not persist a real zone_id.

DROP POLICY IF EXISTS "Tenants read own dns_zones" ON public.cloud_dns_zones;
DROP POLICY IF EXISTS "Tenants manage own dns_zones" ON public.cloud_dns_zones;
CREATE POLICY "Tenants manage own dns_zones" ON public.cloud_dns_zones
  FOR ALL TO authenticated
  USING (tenant_id = auth.uid()::text)
  WITH CHECK (tenant_id = auth.uid()::text);

DROP POLICY IF EXISTS "Tenants manage own dns_records" ON public.cloud_dns_records;
CREATE POLICY "Tenants manage own dns_records" ON public.cloud_dns_records
  FOR ALL TO authenticated
  USING (tenant_id = auth.uid()::text)
  WITH CHECK (tenant_id = auth.uid()::text);

NOTIFY pgrst, 'reload schema';
