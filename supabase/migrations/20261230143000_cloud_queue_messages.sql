-- Platform queue messages for publish / consume / ack on this deployment.
CREATE TABLE IF NOT EXISTS public.cloud_queue_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  queue_id UUID NOT NULL,
  body TEXT,
  payload JSONB,
  status TEXT NOT NULL DEFAULT 'available',
  receipt TEXT,
  visible_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.cloud_queue_messages ADD COLUMN IF NOT EXISTS body TEXT;
ALTER TABLE public.cloud_queue_messages ADD COLUMN IF NOT EXISTS payload JSONB;
ALTER TABLE public.cloud_queue_messages ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'available';
ALTER TABLE public.cloud_queue_messages ADD COLUMN IF NOT EXISTS receipt TEXT;
ALTER TABLE public.cloud_queue_messages ADD COLUMN IF NOT EXISTS visible_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.cloud_queue_messages ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_cloud_queue_messages_queue_status
  ON public.cloud_queue_messages (queue_id, status, visible_at);

ALTER TABLE public.cloud_queue_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "queue_messages_select_own" ON public.cloud_queue_messages;
CREATE POLICY "queue_messages_select_own" ON public.cloud_queue_messages
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "queue_messages_write_own" ON public.cloud_queue_messages;
CREATE POLICY "queue_messages_write_own" ON public.cloud_queue_messages
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
