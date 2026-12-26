-- Host SSH for unattended helper-script container creates.
-- Secrets stay on provisioning_settings (service_role / admin only).

ALTER TABLE public.provisioning_settings
  ADD COLUMN IF NOT EXISTS proxmox_ssh_host text,
  ADD COLUMN IF NOT EXISTS proxmox_ssh_port integer DEFAULT 22,
  ADD COLUMN IF NOT EXISTS proxmox_ssh_user text DEFAULT 'root',
  ADD COLUMN IF NOT EXISTS proxmox_ssh_password text;
