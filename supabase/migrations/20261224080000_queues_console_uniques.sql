-- Queues console: one queue name per account.
-- Existing duplicate names are suffixed so the unique index can apply.

UPDATE public.cloud_queues q
SET name = left(q.name, 50) || '-' || left(replace(q.id::text, '-', ''), 8)
WHERE EXISTS (
  SELECT 1
  FROM public.cloud_queues o
  WHERE o.user_id = q.user_id
    AND o.name = q.name
    AND o.id < q.id
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cloud_queues_user_name
  ON public.cloud_queues (user_id, name);

ALTER TABLE public.cloud_queues ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own cloud_queues" ON public.cloud_queues;
CREATE POLICY "Users can manage own cloud_queues" ON public.cloud_queues
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

NOTIFY pgrst, 'reload schema';
