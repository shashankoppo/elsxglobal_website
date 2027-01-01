export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { assertAppEnabled } from '@/lib/apps';
import {
  ensureReferralCode,
  listReferrerRewards,
  publicReferralReward,
  referralRewardPaise,
} from '@/lib/growth/referrals';
import { publishedSiteOrigin } from '@/lib/platform/publicSite';

/**
 * Signed-in customer referral facts use getUser() and the user-scoped client.
 * Code and reward queries always filter to the caller; RLS keeps rows on
 * that account. GET does not accept another user's id.
 */
export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const blocked = await assertAppEnabled(supabase, 'referrals');
    if (blocked) return blocked;

    const code = await ensureReferralCode(supabase, auth.user.id);
    const rewards = (await listReferrerRewards(supabase, auth.user.id)).map(publicReferralReward);
    const site = publishedSiteOrigin();
    return NextResponse.json({
      data: {
        code: code.code,
        share_url: `${site}/vaulthost/pricing?ref=${encodeURIComponent(code.code)}`,
        reward_paise: referralRewardPaise(),
        rewards,
      },
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load referrals' }, { status: 500 });
  }
}
