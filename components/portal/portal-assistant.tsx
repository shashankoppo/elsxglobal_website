'use client';

import { ModularAssistant } from '@/components/site/modular-assistant';

const SUGGESTED = [
  'List my services',
  'Show recent orders',
  'Open a support ticket',
  'How do I renew?',
];

export function PortalAssistant() {
  return (
    <ModularAssistant
      persona="portal"
      title="Portal Assistant"
      subtitle="Live — your services & tickets"
      greeting="I'm your VaultHost portal assistant. I can list your services and orders, and open support tickets using live account tools."
      suggested={SUGGESTED}
    />
  );
}
