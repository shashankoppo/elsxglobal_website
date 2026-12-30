'use client';

import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { ZeroTrustDesk } from '@/components/zerotrust/ZeroTrustDesk';

const LEAF_TAB = {
  overview: 'overview',
  apps: 'apps',
  policies: 'policies',
  identity: 'identity',
  people: 'people',
  groups: 'groups',
  devices: 'devices',
  requests: 'requests',
  tokens: 'tokens',
  traffic: 'traffic',
  sessions: 'sessions',
  logs: 'logs',
  settings: 'settings',
} as const;

export function ZeroTrustDeskLeaf({ deskId, leaf }: { deskId: 'zt-overview' | 'access'; leaf: string }) {
  const tab = LEAF_TAB[leaf as keyof typeof LEAF_TAB];
  if (!tab && leaf !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this Zero Trust desk." />;
  }
  if (deskId === 'access') {
    return <ZeroTrustDesk initialTab={tab === 'overview' || !tab ? 'apps' : tab} deskId="access" />;
  }
  return <ZeroTrustDesk initialTab={tab || 'overview'} deskId="zt-overview" />;
}
