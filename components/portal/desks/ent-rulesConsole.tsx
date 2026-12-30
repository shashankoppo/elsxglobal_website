'use client';

import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';

export { HonestMeter, ProviderStatusBanner };

export function EntRulesConsole({ leaf }: { leaf?: string }) {
  return <EnterpriseDesk kind="rules" leaf={leaf} />;
}

export default EntRulesConsole;
