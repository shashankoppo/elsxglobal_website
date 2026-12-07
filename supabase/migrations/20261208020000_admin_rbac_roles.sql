-- A-01: Multi-role admin RBAC — constrain admin_users.role to known staff roles.
-- Privilege decisions for HTTP still prefer app_metadata (AGENTS.md 2.2);
-- admin_users.role is the operator registry / fallback normalization source.

-- Normalize legacy values before adding CHECK
UPDATE public.admin_users
SET role = CASE
  WHEN lower(coalesce(role, 'admin')) IN ('superadmin', 'master_admin', 'master', 'admin') THEN 'admin'
  WHEN lower(role) IN ('billing', 'billing_admin') THEN 'billing_admin'
  WHEN lower(role) IN ('support', 'support_admin') THEN 'support_admin'
  WHEN lower(role) IN ('ops', 'ops_admin') THEN 'ops_admin'
  WHEN lower(role) IN ('readonly', 'readonly_admin', 'viewer') THEN 'readonly_admin'
  ELSE 'admin'
END;

ALTER TABLE public.admin_users DROP CONSTRAINT IF EXISTS admin_users_role_check;
ALTER TABLE public.admin_users
  ADD CONSTRAINT admin_users_role_check
  CHECK (role IN ('admin', 'superadmin', 'master_admin', 'billing_admin', 'support_admin', 'ops_admin', 'readonly_admin'));

CREATE INDEX IF NOT EXISTS idx_admin_users_role ON public.admin_users(role)
  WHERE is_active = true;

COMMENT ON COLUMN public.admin_users.role IS
  'Staff role registry: admin/superadmin/master_admin=full; billing_admin|support_admin|ops_admin|readonly_admin=scoped. Mirror into auth.users app_metadata for middleware.';
