-- KV console: one namespace name per account, one key per namespace.
-- Existing duplicate names are suffixed so the unique indexes can apply.

UPDATE public.cloud_kv_namespaces n
SET name = left(n.name, 50) || '-' || left(replace(n.id::text, '-', ''), 8)
WHERE EXISTS (
  SELECT 1
  FROM public.cloud_kv_namespaces o
  WHERE o.user_id = n.user_id
    AND o.name = n.name
    AND o.id < n.id
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cloud_kv_namespaces_user_name
  ON public.cloud_kv_namespaces (user_id, name);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cloud_kv_entries_namespace_key
  ON public.cloud_kv_entries (namespace_id, key);

DROP POLICY IF EXISTS "Users can manage own cloud_kv_namespaces" ON public.cloud_kv_namespaces;
CREATE POLICY "Users can manage own cloud_kv_namespaces" ON public.cloud_kv_namespaces
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage own cloud_kv_entries" ON public.cloud_kv_entries;
CREATE POLICY "Users can manage own cloud_kv_entries" ON public.cloud_kv_entries
  FOR ALL TO authenticated
  USING (
    user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.cloud_kv_namespaces n
      WHERE n.id = cloud_kv_entries.namespace_id
        AND n.user_id = auth.uid()
    )
  )
  WITH CHECK (
    user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.cloud_kv_namespaces n
      WHERE n.id = cloud_kv_entries.namespace_id
        AND n.user_id = auth.uid()
    )
  );

NOTIFY pgrst, 'reload schema';
