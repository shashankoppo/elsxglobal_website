'use client';

import { ModularAssistant } from '@/components/site/modular-assistant';

const SUGGESTED = [
  'Probe LiteLLM',
  'Show open tickets',
  'Show recent orders',
  'Where do I deliver credentials?',
];

export function AdminAssistant() {
  return (
    <ModularAssistant
      persona="admin"
      title="Ops Agent Mesh"
      subtitle="Ops · knowledge · dual-control aware"
      greeting="I'm the admin ops agent. I can probe LiteLLM, list live tickets and orders, and give the exact desk path. Cloud mutations still go through Action Gateway."
      suggested={SUGGESTED}
    />
  );
}
