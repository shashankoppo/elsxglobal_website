export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import { assertAppEnabled } from '@/lib/apps';
import {
  ensureReferralCode,
  listReferrerRewards,
  referralRewardPaise,
} from '@/lib/growth/referrals';

export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const admin = createServiceClient();
    const blocked = await assertAppEnabled(admin, 'referrals');
    if (blocked) return blocked;

    const code = await ensureReferralCode(admin, auth.user.id);
    const rewards = await listReferrerRewards(admin, auth.user.id);
    const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.elsxglobal.com';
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
