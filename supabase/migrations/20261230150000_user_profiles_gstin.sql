-- Optional GSTIN stored on the customer profile for later checkout reuse.
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS gstin TEXT;
