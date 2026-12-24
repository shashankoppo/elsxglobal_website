-- Partner applications: authorized is distinct from approved.
-- Review records a decision. Staff authorize creates the reseller office.

ALTER TABLE public.partner_applications ADD COLUMN IF NOT EXISTS reseller_id UUID;
ALTER TABLE public.partner_applications ADD COLUMN IF NOT EXISTS authorized_at TIMESTAMPTZ;

DO $$
DECLARE
  r record;
BEGIN
  IF to_regclass('public.partner_applications') IS NULL THEN
    RETURN;
  END IF;
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.partner_applications'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.partner_applications DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.partner_applications
  DROP CONSTRAINT IF EXISTS partner_applications_status_check;
ALTER TABLE public.partner_applications
  ADD CONSTRAINT partner_applications_status_check
  CHECK (status IN ('pending', 'review', 'approved', 'authorized', 'rejected'));

CREATE INDEX IF NOT EXISTS idx_partner_applications_reseller
  ON public.partner_applications(reseller_id);

DROP POLICY IF EXISTS "partner_applications_own_select" ON public.partner_applications;
CREATE POLICY "partner_applications_own_select" ON public.partner_applications
  FOR SELECT TO authenticated
  USING (user_id IS NOT NULL AND user_id = auth.uid());

DROP POLICY IF EXISTS "partner_applications_email_select" ON public.partner_applications;
CREATE POLICY "partner_applications_email_select" ON public.partner_applications
  FOR SELECT TO authenticated
  USING (
    user_id IS NULL
    AND contact_email IS NOT NULL
    AND lower(contact_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

GRANT SELECT ON TABLE public.partner_applications TO authenticated;

NOTIFY pgrst, 'reload schema';
