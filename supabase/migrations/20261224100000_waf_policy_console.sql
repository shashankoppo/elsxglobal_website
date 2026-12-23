-- WAF policy console: optional target hostname + per-account unique names.
-- This migration stores inventory only. It does not attach a live WAF adapter.

ALTER TABLE public.edge_waf_policies
  ADD COLUMN IF NOT EXISTS target_domain text;

UPDATE public.edge_waf_policies p
SET name = left(COALESCE(p.name, 'policy'), 70) || '-' || left(replace(p.id::text, '-', ''), 8)
WHERE EXISTS (
  SELECT 1
  FROM public.edge_waf_policies o
  WHERE o.user_id = p.user_id
    AND o.name = p.name
    AND o.id < p.id
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_edge_waf_policies_user_name
  ON public.edge_waf_policies (user_id, name);

CREATE INDEX IF NOT EXISTS idx_edge_waf_policies_user_id
  ON public.edge_waf_policies (user_id);
