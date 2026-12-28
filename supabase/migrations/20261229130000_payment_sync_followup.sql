-- PAYG meter rows store cloud resource ids (buckets, tunnels), not hosting_services ids.
-- Keep service_id as a UUID column and drop the hosting_services foreign key when present.

DO $$
DECLARE
  rec record;
BEGIN
  IF to_regclass('public.usage_records') IS NULL THEN
    RETURN;
  END IF;
  FOR rec IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.conrelid = 'public.usage_records'::regclass
      AND c.contype = 'f'
      AND pg_get_constraintdef(c.oid) ILIKE '%hosting_services%'
  LOOP
    EXECUTE format('ALTER TABLE public.usage_records DROP CONSTRAINT IF EXISTS %I', rec.conname);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
