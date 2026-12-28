-- NameSilo sandbox flag. Live and sandbox keys are different NameSilo accounts.
ALTER TABLE public.provisioning_settings
  ADD COLUMN IF NOT EXISTS namesilo_sandbox boolean DEFAULT false;

COMMENT ON COLUMN public.provisioning_settings.namesilo_sandbox IS
  'When true, NameSilo calls use sandbox.namesilo.com and the sandbox API key.';
