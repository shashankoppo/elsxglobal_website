-- Domains can be bought for up to 10 years, so orders must accept 120 months.
ALTER TABLE public.hosting_orders DROP CONSTRAINT IF EXISTS hosting_orders_term_months_check;
ALTER TABLE public.hosting_orders
  ADD CONSTRAINT hosting_orders_term_months_check CHECK (term_months >= 1 AND term_months <= 120);

-- Pricing history keeps who changed what and the before/after values.
ALTER TABLE public.domain_price_history ADD COLUMN IF NOT EXISTS actor text NOT NULL DEFAULT '';
ALTER TABLE public.domain_price_history ADD COLUMN IF NOT EXISTS changes jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_domain_operations_service ON public.domain_operations (service_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_domain_price_history_created ON public.domain_price_history (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hosting_orders_created_desc ON public.hosting_orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hosting_orders_renewal_service ON public.hosting_orders (renewal_service_id);
CREATE INDEX IF NOT EXISTS idx_admin_activity_log_created ON public.admin_activity_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_key_usage_created ON public.api_key_usage (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_staff_login_events_created ON public.staff_login_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_webhook_events_created ON public.payment_webhook_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orchestration_jobs_created ON public.orchestration_jobs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mail_outbox_created ON public.mail_outbox (created_at DESC);
