'use client';

import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';

export { HonestMeter, ProviderStatusBanner };

export function EntAuditConsole({ leaf }: { leaf?: string }) {
  return <EnterpriseDesk kind="audit" leaf={leaf} />;
}

export default EntAuditConsole;
