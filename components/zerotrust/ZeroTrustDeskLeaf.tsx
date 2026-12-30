'use client';

import { AccountProductLeaf } from '@/components/portal/leaves/AccountProductLeaf';

export function ZeroTrustDeskLeaf({ deskId, leaf }: { deskId: 'zt-overview' | 'access'; leaf: string }) {
  return <AccountProductLeaf deskId={deskId} leaf={leaf} />;
}
