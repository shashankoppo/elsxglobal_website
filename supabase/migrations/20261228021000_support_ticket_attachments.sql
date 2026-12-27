-- Support ticket attachments. Bytes stay in storage; this table stores metadata.

CREATE TABLE IF NOT EXISTS public.ticket_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL,
  user_id UUID NOT NULL,
  file_name TEXT NOT NULL,
  content_type TEXT,
  byte_size INTEGER NOT NULL DEFAULT 0,
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ticket_attachments_ticket
  ON public.ticket_attachments (ticket_id, created_at DESC);

ALTER TABLE public.ticket_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ticket_attachments_service" ON public.ticket_attachments;
CREATE POLICY "ticket_attachments_service" ON public.ticket_attachments
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "ticket_attachments_own_select" ON public.ticket_attachments;
CREATE POLICY "ticket_attachments_own_select" ON public.ticket_attachments
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_attachments.ticket_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "ticket_attachments_own_insert" ON public.ticket_attachments;
CREATE POLICY "ticket_attachments_own_insert" ON public.ticket_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_attachments.ticket_id
        AND t.user_id = auth.uid()
    )
  );

GRANT ALL ON TABLE public.ticket_attachments TO postgres, service_role, authenticator;
GRANT SELECT, INSERT ON TABLE public.ticket_attachments TO authenticated;

NOTIFY pgrst, 'reload schema';
