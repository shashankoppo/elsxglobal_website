-- Portal sidebar listing preference. Default ON shows the full service catalog.
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS portal_show_full_catalog BOOLEAN NOT NULL DEFAULT true;

NOTIFY pgrst, 'reload schema';
