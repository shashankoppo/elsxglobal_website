-- Staff record onion hostnames. Customers may file and disable requests only.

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
    RETURN NEW;
  END IF;

  IF NEW.onion_hostname IS DISTINCT FROM OLD.onion_hostname THEN
    RAISE EXCEPTION 'onion hostname is recorded by staff';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'disabled' THEN
    RAISE EXCEPTION 'onion status is staff-controlled except disable';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS onion_services_guard_customer_writes ON public.onion_services;
CREATE TRIGGER onion_services_guard_customer_writes
  BEFORE INSERT OR UPDATE ON public.onion_services
  FOR EACH ROW
  EXECUTE FUNCTION public.onion_services_guard_customer_writes();

DROP POLICY IF EXISTS onion_services_own ON public.onion_services;
DROP POLICY IF EXISTS "onion_services_own" ON public.onion_services;

DROP POLICY IF EXISTS onion_services_select_own ON public.onion_services;
DROP POLICY IF EXISTS "onion_services_select_own" ON public.onion_services;
CREATE POLICY onion_services_select_own ON public.onion_services
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS onion_services_insert_own ON public.onion_services;
DROP POLICY IF EXISTS "onion_services_insert_own" ON public.onion_services;
CREATE POLICY onion_services_insert_own ON public.onion_services
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND onion_hostname IS NULL
    AND status = 'pending_manual'
  );

DROP POLICY IF EXISTS onion_services_update_own ON public.onion_services;
DROP POLICY IF EXISTS "onion_services_update_own" ON public.onion_services;
CREATE POLICY onion_services_update_own ON public.onion_services
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
