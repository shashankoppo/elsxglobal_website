'use client';

import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { deskContract } from '@/lib/portal/desk-contract';
import { MarketplaceLeaves, OpensourceLeaves } from '@/components/portal/leaves/AccountSettingsLeaves';
import { AlertsLeaves, AnalyticsLeaves, DomainsLeaves, EmailLeaves, UsageLeaves } from '@/components/portal/leaves/AccountLeaves';
import { AccessSettingsConsole } from '@/components/portal/desks/access-settingsConsole';
import { ApiTokensConsole } from '@/components/portal/desks/api-tokensConsole';
import { MembersConsole } from '@/components/portal/desks/membersConsole';
import { ProfileConsole } from '@/components/portal/desks/profileConsole';
import { ZeroTrustDeskLeaf } from '@/components/zerotrust/ZeroTrustDeskLeaf';

export function AccountProductLeaf({ deskId, leaf }: { deskId: string; leaf: string }) {
  const service = catalogServiceById(deskId);
  const contract = service ? deskContract(service) : null;
  if (!service || !contract) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (
    !contract.leaves.some((item) => item.id === leaf) &&
    leaf !== 'overview' &&
    !['records', 'events', 'query', 'alerts'].includes(leaf)
  ) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  if (deskId === 'domain-list') return <DomainsLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'email-routing') return <EmailLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'analytics') return <AnalyticsLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'usage') return <UsageLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'alerts') return <AlertsLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'profile') return <ProfileConsole leaf={leaf} />;
  if (deskId === 'members') return <MembersConsole leaf={leaf} />;
  if (deskId === 'api-tokens') return <ApiTokensConsole leaf={leaf} />;
  if (deskId === 'integration-apps') return <MarketplaceLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'oss-stack') return <OpensourceLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'access-settings') return <AccessSettingsConsole leaf={leaf} />;
  if (deskId === 'zt-overview') return <ZeroTrustDeskLeaf deskId="zt-overview" leaf={leaf} />;
  if (deskId === 'access') return <ZeroTrustDeskLeaf deskId="access" leaf={leaf} />;

  return <ConsoleEmpty title="Account leaf is not bound" hint="That account desk does not have a product editor on this leaf." />;
}
