/**
 * Server onion inventory. Connector probes stay here.
 * Client desks import sanitizers from inventory-shared.ts.
 */

import { getConnector } from '@/lib/modules/connectors';
import {
  adapterFromProbe,
  type OnionAdapterView,
} from '@/lib/onion/inventory-shared';

export * from '@/lib/onion/inventory-shared';

export async function probeOnionAdapter(): Promise<OnionAdapterView> {
  const configured = Boolean(process.env.TOR_CONTROL_URL?.trim());
  const checkedAt = new Date().toISOString();
  if (!configured) {
    return adapterFromProbe({ configured: false, reachable: false, checkedAt });
  }
  const connector = getConnector('tor-onion');
  if (!connector) {
    return adapterFromProbe({ configured: true, reachable: false, checkedAt });
  }
  try {
    const health = await connector.healthcheck();
    return adapterFromProbe({
      configured: true,
      reachable: Boolean(health.ok),
      checkedAt: health.checkedAt || checkedAt,
    });
  } catch {
    return adapterFromProbe({ configured: true, reachable: false, checkedAt });
  }
}
