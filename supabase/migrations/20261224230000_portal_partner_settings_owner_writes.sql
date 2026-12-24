-- Portal partner-settings uses the signed-in owner client.
-- Collaboration settings already scope rows to user_id = auth.uid().
-- Reseller brand mirror needs a column-limited UPDATE so owners can write
-- brand kit fields and cannot change commercial columns.

ALTER TABLE public.partner_collaboration_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "partner_collab_settings_own" ON public.partner_collaboration_settings;
CREATE POLICY "partner_collab_settings_own" ON public.partner_collaboration_settings
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON TABLE public.partner_collaboration_settings TO authenticated;
GRANT ALL ON TABLE public.partner_collaboration_settings TO postgres, service_role, authenticator;

ALTER TABLE public.resellers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "resellers_owner_brand_update" ON public.resellers;
CREATE POLICY "resellers_owner_brand_update" ON public.resellers
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT UPDATE (
  brand_logo_url,
  brand_support_email,
  brand_primary_color,
  brand_tagline,
  brand_website_url
) ON TABLE public.resellers TO authenticated;

NOTIFY pgrst, 'reload schema';
