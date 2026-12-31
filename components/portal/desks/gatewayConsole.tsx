'use client';

import { CatalogRecordDesk } from '@/components/zerotrust/catalogRecordDesk';

export function GatewayConsole({ leaf = 'overview' }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      spec={{
        kind: 'gateway',
        title: 'Gateway',
        href: '/portal/desk/gateway',
        honesty:
          'DNS and HTTP policies are stored on this account. Inspect runs a real DNS, HTTP, or TCP probe of the target and records a hit only on a match. Matching block policies reject public /c/ and /w/ requests on this deployment. Network firewall appliances are not attached. This desk does not operate Tor.',
        provider: 'Gateway policy store',
        createLabel: 'Save gateway policy',
        emptyTitle: 'No gateway policies',
        emptyHint: 'Save a DNS or HTTP policy with a match, then inspect a hostname or URL.',
        leaves: [
          { id: 'overview', label: 'Overview' },
          { id: 'policies', label: 'Policies' },
          { id: 'logs', label: 'Logs' },
          { id: 'settings', label: 'Settings' },
        ],
        fields: [
          { key: 'policyMode', label: 'Mode', type: 'select', options: ['dns', 'http', 'network'] },
          { key: 'match', label: 'Match', placeholder: 'example.com' },
          { key: 'actionNote', label: 'Action', type: 'select', options: ['record', 'allow', 'block'] },
        ],
        meters: [
          { label: 'Policies', from: 'count' },
          { label: 'Hits', from: 'stored', key: 'hits' },
        ],
        probe: true,
        probeLabel: 'Probe match',
        inspect: true,
        inspectLabel: 'Inspect target',
        unavailable: [
          'Matching block policies reject /c/ and /w/ on this deployment. This is not a network firewall appliance.',
          'Network firewall appliance inspection is unavailable. Network mode can TCP-probe a saved host:port only.',
        ],
      }}
    />
  );
}

export default GatewayConsole;
