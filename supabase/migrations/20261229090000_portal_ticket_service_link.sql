-- Keep customer support tickets linked to the server they describe.
-- Idempotent for migrate.mjs re-runs. No demo rows.

ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS service_id uuid;

CREATE INDEX IF NOT EXISTS idx_support_tickets_service
  ON public.support_tickets (service_id);

NOTIFY pgrst, 'reload schema';
