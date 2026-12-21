-- Persist agent autonomy mode across process restarts (PR product gap).
ALTER TABLE public.provisioning_settings
  ADD COLUMN IF NOT EXISTS agent_autonomy_mode text;

COMMENT ON COLUMN public.provisioning_settings.agent_autonomy_mode IS
  'observe|assist|propose|execute_gated — admin mesh override; null = env/default';

NOTIFY pgrst, 'reload schema';
