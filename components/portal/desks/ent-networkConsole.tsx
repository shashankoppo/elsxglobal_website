'use client';

import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';

export { HonestMeter, ProviderStatusBanner };

export function EntNetworkConsole({ leaf }: { leaf?: string }) {
  return <EnterpriseDesk kind="network" leaf={leaf} />;
}

export default EntNetworkConsole;
