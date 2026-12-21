'use client';

import { ModularAssistant } from '@/components/site/modular-assistant';

const SUGGESTED = [
  'Probe LiteLLM',
  'Ops snapshot',
  'Where is provisioning?',
  'Open tickets count',
];

export function AdminAssistant() {
  return (
    <ModularAssistant
      persona="admin"
      title="Ops Copilot"
      subtitle="Live — LiteLLM + ops tools"
      greeting="I'm the admin ops copilot. I can probe LiteLLM, summarize recent orders/tickets, and point you to the right desk. I won't invent health."
      suggested={SUGGESTED}
    />
  );
}
