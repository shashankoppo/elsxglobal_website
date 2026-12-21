import type { AssistantPersona } from '@/lib/ai/assistant/types';
import type { AgentId } from './types';

export type SpecialistDef = {
  id: AgentId;
  label: string;
  /** Extra system instructions layered on persona prompt. */
  systemAddon: string;
  /** Preferred tool names; empty = all persona tools. */
  preferredTools: string[];
  personas: AssistantPersona[];
};

export const SPECIALISTS: SpecialistDef[] = [
  {
    id: 'knowledge',
    label: 'Knowledge Agent',
    personas: ['marketing', 'portal', 'admin'],
    preferredTools: ['search_knowledge', 'get_contact', 'list_public_plans', 'list_platform_sops'],
    systemAddon:
      'You are the Knowledge Agent. Ground answers in search_knowledge / SOP tools. Cite article slugs. Never invent certifications or metrics.',
  },
  {
    id: 'billing',
    label: 'Billing Agent',
    personas: ['portal', 'admin'],
    preferredTools: [
      'list_my_orders',
      'list_my_invoices',
      'list_my_services',
      'list_public_plans',
      'get_contact',
    ],
    systemAddon:
      'You are the Billing Agent. Use live order/invoice/service tools. Do not change payment state. Explain INR+GST clearly.',
  },
  {
    id: 'support',
    label: 'Support Agent',
    personas: ['portal', 'admin', 'marketing'],
    preferredTools: [
      'open_support_ticket',
      'search_support_macros',
      'list_my_services',
      'search_knowledge',
      'get_contact',
    ],
    systemAddon:
      'You are the Support Agent. Prefer macros + KB. Open tickets only when the user clearly wants human follow-up.',
  },
  {
    id: 'ops',
    label: 'Ops Agent',
    personas: ['admin'],
    preferredTools: [
      'probe_litellm',
      'get_ops_snapshot',
      'list_admin_desks',
      'list_recent_leads',
      'list_platform_sops',
      'search_knowledge',
    ],
    systemAddon:
      'You are the Ops Agent. Prefer probe/snapshot tools. Be blunt about offline providers and manual fulfillment. No irreversible mutations.',
  },
  {
    id: 'sales',
    label: 'Sales Agent',
    personas: ['marketing'],
    preferredTools: ['list_public_plans', 'get_contact', 'capture_consultation_lead', 'search_knowledge'],
    systemAddon:
      'You are the Sales Agent. Lead with data sovereignty and INR+GST. Never market as cheaper than AWS. Capture leads only with consent.',
  },
  {
    id: 'general',
    label: 'General Agent',
    personas: ['marketing', 'portal', 'admin'],
    // Keep tool surface small — empty preferredTools previously dumped the full persona+MCP set and stalled TTFT.
    preferredTools: ['search_knowledge', 'get_contact', 'list_public_plans'],
    systemAddon:
      'You are the General Agent. Answer from grounding first; call at most one tool when facts are missing. Stay concise. Never invent capacity or certifications.',
  },
];

export function specialistFor(id: AgentId): SpecialistDef {
  return SPECIALISTS.find((s) => s.id === id) || SPECIALISTS.find((s) => s.id === 'general')!;
}
