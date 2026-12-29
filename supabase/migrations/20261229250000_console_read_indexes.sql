-- Indexes for the console list, overview, and live-update queries.
DO $$
DECLARE
  spec record;
BEGIN
  FOR spec IN
    SELECT * FROM (VALUES
      ('idx_hosting_orders_created', 'hosting_orders', 'created_at DESC'),
      ('idx_hosting_invoices_created', 'hosting_invoices', 'created_at DESC'),
      ('idx_hosting_invoices_status', 'hosting_invoices', 'status'),
      ('idx_hosting_invoices_order', 'hosting_invoices', 'order_id'),
      ('idx_support_tickets_created', 'support_tickets', 'created_at DESC'),
      ('idx_hosting_services_created', 'hosting_services', 'created_at DESC'),
      ('idx_platform_bus_events_created', 'platform_bus_events', 'created_at'),
      ('idx_admin_notifications_user_created', 'admin_notifications', 'user_id, created_at DESC'),
      ('idx_email_log_created', 'email_log', 'created_at DESC'),
      ('idx_admin_activity_log_created', 'admin_activity_log', 'created_at DESC')
    ) AS t(name, tbl, cols)
  LOOP
    IF to_regclass('public.' || spec.tbl) IS NOT NULL THEN
      EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (%s)', spec.name, spec.tbl, spec.cols);
    END IF;
  END LOOP;
END $$;
