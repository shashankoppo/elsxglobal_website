-- Portal referrals reads the signed-in customer's own code and rewards.
-- Tables already enable RLS; re-assert owner policies and authenticated grants.
-- Attributions stay service-role for checkout writes; owners may SELECT their rows.

ALTER TABLE public.referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_attributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_rewards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "referral_codes_own" ON public.referral_codes;
CREATE POLICY "referral_codes_own" ON public.referral_codes
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "referral_rewards_own" ON public.referral_rewards;
CREATE POLICY "referral_rewards_own" ON public.referral_rewards
  FOR SELECT TO authenticated
  USING (referrer_user_id = auth.uid());

DROP POLICY IF EXISTS "referral_attributions_own" ON public.referral_attributions;
CREATE POLICY "referral_attributions_own" ON public.referral_attributions
  FOR SELECT TO authenticated
  USING (referrer_user_id = auth.uid() OR referee_user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON TABLE public.referral_codes TO authenticated;
GRANT SELECT ON TABLE public.referral_rewards TO authenticated;
GRANT SELECT ON TABLE public.referral_attributions TO authenticated;
GRANT ALL ON TABLE public.referral_codes TO postgres, service_role, authenticator;
GRANT ALL ON TABLE public.referral_attributions TO postgres, service_role, authenticator;
GRANT ALL ON TABLE public.referral_rewards TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
