'use client';

import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';

export { HonestMeter, ProviderStatusBanner };

export function EntZtConsole({ leaf }: { leaf?: string }) {
  return <EnterpriseDesk kind="zt" leaf={leaf} />;
}

export default EntZtConsole;
