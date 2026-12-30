'use client';

import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';

export { HonestMeter, ProviderStatusBanner };

export function EntSupportConsole({ leaf }: { leaf?: string }) {
  return <EnterpriseDesk kind="support" leaf={leaf} />;
}

export default EntSupportConsole;
