'use client';

import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';
import { ZONE_LEAVES } from '@/lib/portal/catalog-leaves';
import { DomainZoneDnsLeaf } from '../../zone-dns-leaf';
import { DomainZoneOverviewLeaf } from '../../zone-overview-leaf';
import WafPage from '@/app/(portal)/portal/cloud/waf/page';
import CdnPage from '@/app/(portal)/portal/cloud/cdn/page';
import TunnelsPage from '@/app/(portal)/portal/cloud/tunnels/page';
import AnalyticsPage from '@/app/(portal)/portal/analytics/page';

export default function DomainZoneLeafPage({ params }: { params: { leaf: string } }) {
  const leaf = ZONE_LEAVES.find((item) => item.id === params.leaf);
  if (!leaf) {
    return <ConsoleEmpty title="Unknown zone page" hint="That zone leaf is not on this portal." />;
  }
  if (leaf.id === 'overview') return <DomainZoneOverviewLeaf />;
  if (leaf.id === 'dns') return <DomainZoneDnsLeaf />;
  if (leaf.id === 'ssl') return <UniqueDeskLeaf deskId="ssl" leaf="overview" />;
  if (leaf.id === 'security' || leaf.id === 'waf') return <WafPage />;
  if (leaf.id === 'speed') return <UniqueDeskLeaf deskId="speed" leaf="overview" />;
  if (leaf.id === 'caching') return <CdnPage />;
  if (leaf.id === 'rules') return <UniqueDeskLeaf deskId="cache-rules" leaf="overview" />;
  if (leaf.id === 'network') return <TunnelsPage />;
  if (leaf.id === 'traffic') return <UniqueDeskLeaf deskId="load-balancing" leaf="overview" />;
  if (leaf.id === 'analytics') return <AnalyticsPage />;
  return <ConsoleEmpty title="Unknown zone page" hint="That zone leaf is not on this portal." />;
}
