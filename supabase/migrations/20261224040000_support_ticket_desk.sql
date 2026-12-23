-- Support desk: keep title/message aliases, staff replies, and authenticated grants.
-- Canonical columns remain subject/description (NOT NULL on original schema).

ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS message text;

UPDATE public.support_tickets
SET
  title = COALESCE(NULLIF(title, ''), subject),
  message = COALESCE(NULLIF(message, ''), description)
WHERE title IS NULL OR btrim(title) = '' OR message IS NULL OR btrim(message) = '';

UPDATE public.support_tickets
SET
  subject = COALESCE(NULLIF(subject, ''), title, 'Support ticket'),
  description = COALESCE(NULLIF(description, ''), message, '')
WHERE subject IS NULL OR btrim(subject) = '' OR description IS NULL;

ALTER TABLE public.ticket_replies
  ADD COLUMN IF NOT EXISTS sender_email text;

ALTER TABLE public.ticket_replies
  ALTER COLUMN user_id DROP NOT NULL;

DROP POLICY IF EXISTS "insert_own_ticket_replies" ON public.ticket_replies;
CREATE POLICY "insert_own_ticket_replies" ON public.ticket_replies
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.support_tickets
      WHERE support_tickets.id = ticket_replies.ticket_id
        AND support_tickets.user_id = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE ON TABLE public.support_tickets TO authenticated;
GRANT SELECT, INSERT ON TABLE public.ticket_replies TO authenticated;
GRANT ALL ON TABLE public.support_tickets TO postgres, service_role, authenticator;
GRANT ALL ON TABLE public.ticket_replies TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
