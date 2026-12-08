-- Reseller / partner program: GSTIN is mandatory (not optional).
-- Active and suspended partners must carry a 15-char GSTIN for INR+GST billing.

ALTER TABLE public.resellers
  ADD COLUMN IF NOT EXISTS gst_number TEXT;

ALTER TABLE public.resellers
  ADD COLUMN IF NOT EXISTS contact_email TEXT;

-- Downgrade incomplete partner rows to pending before enforcing GSTIN.
UPDATE public.resellers
SET status = 'pending'
WHERE status IN ('active', 'suspended')
  AND (gst_number IS NULL OR char_length(btrim(gst_number)) <> 15);

-- Pending applications may still be collecting docs; active/suspended require GSTIN.
ALTER TABLE public.resellers DROP CONSTRAINT IF EXISTS resellers_gstin_required_for_partners;
ALTER TABLE public.resellers
  ADD CONSTRAINT resellers_gstin_required_for_partners
  CHECK (
    status = 'pending'
    OR (
      gst_number IS NOT NULL
      AND char_length(btrim(gst_number)) = 15
    )
  );

COMMENT ON COLUMN public.resellers.gst_number IS
  'Mandatory GSTIN for active/suspended reseller & partner accounts (INR+GST billing).';

NOTIFY pgrst, 'reload schema';
