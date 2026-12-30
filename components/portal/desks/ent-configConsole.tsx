'use client';

import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';

export { HonestMeter, ProviderStatusBanner };

export function EntConfigConsole({ leaf }: { leaf?: string }) {
  return <EnterpriseDesk kind="config" leaf={leaf} />;
}

export default EntConfigConsole;
