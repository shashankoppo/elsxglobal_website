'use client';

import { ModularAssistant } from '@/components/site/modular-assistant';

const SUGGESTED = [
  'Probe LiteLLM',
  'Ops snapshot',
  'List platform SOPs',
  'Recent leads',
];

export function AdminAssistant() {
  return (
    <ModularAssistant
      persona="admin"
      title="Ops Agent Mesh"
      subtitle="Ops · knowledge · dual-control aware"
      greeting="I'm the admin ops agent mesh. I route ops/knowledge specialists, probe LiteLLM, summarize tickets/orders, and cite SOPs — never invent health."
      suggested={SUGGESTED}
    />
  );
}
