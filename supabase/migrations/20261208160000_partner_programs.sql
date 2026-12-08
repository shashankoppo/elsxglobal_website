-- Partner programs: reseller, infrastructure collaboration, delivery/outsourcing.
-- Tax identity is jurisdiction-aware (GSTIN in India; local tax id elsewhere).

ALTER TABLE public.resellers ADD COLUMN IF NOT EXISTS jurisdiction TEXT DEFAULT 'IN';
ALTER TABLE public.resellers ADD COLUMN IF NOT EXISTS tax_id TEXT;
ALTER TABLE public.resellers ADD COLUMN IF NOT EXISTS program TEXT DEFAULT 'reseller';

UPDATE public.resellers
SET jurisdiction = COALESCE(NULLIF(btrim(jurisdiction), ''), 'IN'),
    tax_id = COALESCE(NULLIF(btrim(tax_id), ''), NULLIF(btrim(gst_number), ''))
WHERE true;

UPDATE public.resellers
SET status = 'pending'
WHERE status IN ('active', 'suspended')
  AND (
    (COALESCE(jurisdiction, 'IN') = 'IN' AND (gst_number IS NULL OR char_length(btrim(gst_number)) <> 15))
    OR (COALESCE(jurisdiction, 'IN') <> 'IN' AND (tax_id IS NULL OR char_length(btrim(tax_id)) < 5))
  );

ALTER TABLE public.resellers DROP CONSTRAINT IF EXISTS resellers_gstin_required_for_partners;
ALTER TABLE public.resellers DROP CONSTRAINT IF EXISTS resellers_tax_identity_required;
ALTER TABLE public.resellers
  ADD CONSTRAINT resellers_tax_identity_required
  CHECK (
    status = 'pending'
    OR (
      COALESCE(jurisdiction, 'IN') = 'IN'
      AND gst_number IS NOT NULL
      AND char_length(btrim(gst_number)) = 15
    )
    OR (
      COALESCE(jurisdiction, 'IN') <> 'IN'
      AND tax_id IS NOT NULL
      AND char_length(btrim(tax_id)) BETWEEN 5 AND 32
    )
  );

CREATE TABLE IF NOT EXISTS public.partner_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program TEXT NOT NULL CHECK (program IN ('reseller', 'infra', 'delivery')),
  company_name TEXT NOT NULL,
  contact_name TEXT,
  contact_email TEXT NOT NULL,
  jurisdiction TEXT NOT NULL,
  tax_id TEXT NOT NULL,
  website TEXT,
  regions TEXT,
  capacity_summary TEXT,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'review', 'approved', 'rejected')),
  user_id UUID,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partner_applications_status ON public.partner_applications(status);
CREATE INDEX IF NOT EXISTS idx_partner_applications_email ON public.partner_applications(contact_email);

ALTER TABLE public.partner_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "partner_applications_service" ON public.partner_applications;
CREATE POLICY "partner_applications_service" ON public.partner_applications
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "partner_applications_own_select" ON public.partner_applications;
CREATE POLICY "partner_applications_own_select" ON public.partner_applications
  FOR SELECT TO authenticated
  USING (user_id IS NOT NULL AND user_id = auth.uid());

GRANT ALL ON TABLE public.partner_applications TO postgres, service_role, authenticator;
GRANT SELECT ON TABLE public.partner_applications TO authenticated;

NOTIFY pgrst, 'reload schema';
