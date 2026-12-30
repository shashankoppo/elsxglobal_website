'use client';

import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { deskContract } from '@/lib/portal/desk-contract';
import {
  AccessSettingsLeaves,
  MarketplaceLeaves,
  MembersLeaves,
  OpensourceLeaves,
  ProfileLeaves,
} from '@/components/portal/leaves/AccountSettingsLeaves';
import { AlertsLeaves, AnalyticsLeaves, DomainsLeaves, EmailLeaves, UsageLeaves } from '@/components/portal/leaves/AccountLeaves';
import { ZeroTrustLeaves } from '@/components/portal/leaves/ZeroTrustLeaves';

export function AccountProductLeaf({ deskId, leaf }: { deskId: string; leaf: string }) {
  const service = catalogServiceById(deskId);
  const contract = service ? deskContract(service) : null;
  if (!service || !contract) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (!contract.leaves.some((item) => item.id === leaf) && leaf !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  if (deskId === 'domain-list') return <DomainsLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'email-routing') return <EmailLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'analytics') return <AnalyticsLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'usage') return <UsageLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'alerts') return <AlertsLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'profile') return <ProfileLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'members') return <MembersLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'integration-apps') return <MarketplaceLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'oss-stack') return <OpensourceLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'access-settings') return <AccessSettingsLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'zt-overview' || deskId === 'access') return <ZeroTrustLeaves contract={contract} leaf={leaf} />;

  return <ConsoleEmpty title="Account leaf is not bound" hint="That account desk does not have a product editor on this leaf." />;
}
