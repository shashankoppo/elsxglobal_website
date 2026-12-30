import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';
import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';
import { ZONE_LEAVES } from '@/lib/portal/catalog-leaves';

const TARGET: Record<string, { mode: 'dedicated' | 'unique'; deskId: string; leaf: string }> = {
  dns: { mode: 'dedicated', deskId: 'dns', leaf: 'records' },
  ssl: { mode: 'unique', deskId: 'ssl', leaf: 'certificates' },
  security: { mode: 'dedicated', deskId: 'waf', leaf: 'rules' },
  waf: { mode: 'dedicated', deskId: 'waf', leaf: 'rules' },
  speed: { mode: 'unique', deskId: 'speed', leaf: 'overview' },
  caching: { mode: 'dedicated', deskId: 'cache', leaf: 'overview' },
  rules: { mode: 'unique', deskId: 'cache-rules', leaf: 'rules' },
  network: { mode: 'dedicated', deskId: 'tunnels', leaf: 'overview' },
  traffic: { mode: 'unique', deskId: 'load-balancing', leaf: 'health' },
  analytics: { mode: 'unique', deskId: 'analytics', leaf: 'overview' },
};

export default function DomainZoneLeafPage({ params }: { params: { leaf: string } }) {
  const leaf = ZONE_LEAVES.find((item) => item.id === params.leaf);
  if (!leaf || leaf.id === 'overview') {
    return <ConsoleEmpty title="Unknown zone page" hint="That zone leaf is not on this portal." />;
  }
  const target = TARGET[leaf.id];
  if (!target) {
    return <ConsoleEmpty title="Unknown zone page" hint="That zone leaf is not on this portal." />;
  }
  if (target.mode === 'dedicated') {
    return <DedicatedDeskLeaf deskId={target.deskId} leaf={target.leaf} />;
  }
  return <UniqueDeskLeaf deskId={target.deskId} leaf={target.leaf} />;
}
