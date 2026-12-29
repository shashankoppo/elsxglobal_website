-- Web console (Guacamole) login is separate from the server SSH/RDP login.
ALTER TABLE public.hosting_services ADD COLUMN IF NOT EXISTS console_username text;
ALTER TABLE public.hosting_services ADD COLUMN IF NOT EXISTS console_password text;

NOTIFY pgrst, 'reload schema';
