'use client';

import { ModularAssistant } from '@/components/site/modular-assistant';

const SUGGESTED = [
  'How do I create an account?',
  'Show me hosting plans',
  'Give me checkout steps',
  'Book a consultation',
];

/**
 * Public marketing assistant (root layout).
 * Multi-agent mesh: sales/knowledge specialists + KB grounding + session memory.
 */
export function EnterpriseAssistant() {
  return (
    <ModularAssistant
      persona="marketing"
      title="ELSxGlobal Agent"
      subtitle="Multi-agent · grounded · live tools"
      greeting="I'm the ELSxGlobal agent mesh. I route to sales/knowledge specialists, ground on our KB, and use live plan/contact tools — not scripted replies."
      suggested={SUGGESTED}
      hideOnPrefixes={['/portal', '/admin']}
    />
  );
}
