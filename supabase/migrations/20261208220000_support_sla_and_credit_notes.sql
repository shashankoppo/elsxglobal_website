-- Support response clocks and a credit note row after an exceptional refund.
-- A credit note does not move money by itself.

ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS first_response_at timestamptz,
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz;

CREATE TABLE IF NOT EXISTS public.credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  order_id uuid,
  invoice_id uuid,
  amount integer NOT NULL,
  reason text NOT NULL,
  refund_reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_notes_user ON public.credit_notes (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_credit_notes_order ON public.credit_notes (order_id);

ALTER TABLE public.credit_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "credit_notes_select_own" ON public.credit_notes;
CREATE POLICY "credit_notes_select_own" ON public.credit_notes
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "credit_notes_service" ON public.credit_notes;
CREATE POLICY "credit_notes_service" ON public.credit_notes
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

GRANT SELECT ON TABLE public.credit_notes TO authenticated;
GRANT ALL ON TABLE public.credit_notes TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
