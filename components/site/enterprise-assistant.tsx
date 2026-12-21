'use client';

import { ModularAssistant } from '@/components/site/modular-assistant';

const SUGGESTED = [
  'What is VaultHost?',
  'Show me hosting plans',
  'How do I contact sales?',
  'Book a consultation',
];

/**
 * Public marketing assistant (root layout).
 * Backed by POST /api/assistant/chat with persona=marketing + LiteLLM tools.
 * Hidden on portal/admin so those shells use their own personas.
 */
export function EnterpriseAssistant() {
  return (
    <ModularAssistant
      persona="marketing"
      title="ELSxGlobal Assistant"
      subtitle="Live — plans, contact, consult"
      greeting="I'm the ELSxGlobal Enterprise Assistant. Ask about VaultHost, plans, or book a consultation — I use live tools, not scripted replies."
      suggested={SUGGESTED}
      hideOnPrefixes={['/portal', '/admin']}
    />
  );
}
