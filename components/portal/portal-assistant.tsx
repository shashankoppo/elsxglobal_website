'use client';

import { ModularAssistant } from '@/components/site/modular-assistant';

const SUGGESTED = [
  'List my services',
  'Show recent invoices',
  'Open a support ticket',
  'How do I renew?',
];

export function PortalAssistant() {
  return (
    <ModularAssistant
      persona="portal"
      title="Portal Agent"
      subtitle="Billing · support · knowledge"
      greeting="I'm your VaultHost portal agent. I route billing/support specialists, ground on KB, and use live account tools for services, invoices, and tickets."
      suggested={SUGGESTED}
    />
  );
}
