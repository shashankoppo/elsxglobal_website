-- Persist last onion customer-notice mail status so staff can see it after reload
-- and retry skipped/unavailable mail. Customers cannot write these columns.

ALTER TABLE public.onion_services
  ADD COLUMN IF NOT EXISTS last_customer_notice_kind text,
  ADD COLUMN IF NOT EXISTS last_customer_notice_title text,
  ADD COLUMN IF NOT EXISTS last_customer_notice_message text,
  ADD COLUMN IF NOT EXISTS last_customer_notice_hostname text,
  ADD COLUMN IF NOT EXISTS last_customer_mail_status text,
  ADD COLUMN IF NOT EXISTS last_customer_mail_detail text,
  ADD COLUMN IF NOT EXISTS last_customer_notice_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'onion_services_last_notice_kind_check'
  ) THEN
    ALTER TABLE public.onion_services
      ADD CONSTRAINT onion_services_last_notice_kind_check
      CHECK (
        last_customer_notice_kind IS NULL
        OR last_customer_notice_kind IN (
          'hostname_recorded',
          'hostname_replaced',
          'status_failed',
          'status_disabled'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'onion_services_last_mail_status_check'
  ) THEN
    ALTER TABLE public.onion_services
      ADD CONSTRAINT onion_services_last_mail_status_check
      CHECK (
        last_customer_mail_status IS NULL
        OR last_customer_mail_status IN (
          'sent',
          'unavailable',
          'failed',
          'skipped',
          'not_attempted'
        )
      );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.onion_services_guard_customer_writes()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  jwt_role text;
BEGIN
  jwt_role := coalesce(auth.role(), '');
  IF jwt_role IN ('service_role', 'postgres', 'supabase_admin')
     OR current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.onion_hostname := NULL;
    NEW.status := 'pending_manual';
    NEW.last_customer_notice_kind := NULL;
    NEW.last_customer_notice_title := NULL;
    NEW.last_customer_notice_message := NULL;
    NEW.last_customer_notice_hostname := NULL;
    NEW.last_customer_mail_status := NULL;
    NEW.last_customer_mail_detail := NULL;
    NEW.last_customer_notice_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.onion_hostname IS DISTINCT FROM OLD.onion_hostname THEN
    RAISE EXCEPTION 'onion hostname is recorded by staff';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'disabled' THEN
    RAISE EXCEPTION 'onion status is staff-controlled except disable';
  END IF;

  IF NEW.last_customer_notice_kind IS DISTINCT FROM OLD.last_customer_notice_kind
     OR NEW.last_customer_notice_title IS DISTINCT FROM OLD.last_customer_notice_title
     OR NEW.last_customer_notice_message IS DISTINCT FROM OLD.last_customer_notice_message
     OR NEW.last_customer_notice_hostname IS DISTINCT FROM OLD.last_customer_notice_hostname
     OR NEW.last_customer_mail_status IS DISTINCT FROM OLD.last_customer_mail_status
     OR NEW.last_customer_mail_detail IS DISTINCT FROM OLD.last_customer_mail_detail
     OR NEW.last_customer_notice_at IS DISTINCT FROM OLD.last_customer_notice_at THEN
    RAISE EXCEPTION 'onion customer notice mail status is staff-controlled';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS onion_services_guard_customer_writes ON public.onion_services;
CREATE TRIGGER onion_services_guard_customer_writes
  BEFORE INSERT OR UPDATE ON public.onion_services
  FOR EACH ROW
  EXECUTE FUNCTION public.onion_services_guard_customer_writes();
