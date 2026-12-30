'use client';

import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';

export { HonestMeter, ProviderStatusBanner };

export function EntSlaConsole({ leaf }: { leaf?: string }) {
  return <EnterpriseDesk kind="sla" leaf={leaf} />;
}

export default EntSlaConsole;
