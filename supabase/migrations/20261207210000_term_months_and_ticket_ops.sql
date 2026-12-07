-- Monthly prepaid term (1–5) + support ticket ops fields for precise admin maintenance.
-- Idempotent.

ALTER TABLE hosting_orders
  ADD COLUMN IF NOT EXISTS term_months integer NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'hosting_orders_term_months_check'
  ) THEN
    ALTER TABLE hosting_orders
      ADD CONSTRAINT hosting_orders_term_months_check
      CHECK (term_months >= 1 AND term_months <= 12);
  END IF;
END $$;

COMMENT ON COLUMN hosting_orders.term_months IS
  'Prepaid month count. For billing_cycle=monthly use 1–5; semi_annual=6; annual=12.';

ALTER TABLE support_tickets
  ADD COLUMN IF NOT EXISTS assigned_to text,
  ADD COLUMN IF NOT EXISTS internal_notes text,
  ADD COLUMN IF NOT EXISTS user_email text,
  ADD COLUMN IF NOT EXISTS service_id uuid;

CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_assigned ON support_tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_hosting_orders_term_months ON hosting_orders(term_months);
