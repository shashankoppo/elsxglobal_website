import type { AssistantPersona } from '@/lib/ai/assistant/types';
import type { AgentId } from './types';
import { specialistFor } from './specialists';

/**
 * Fast heuristic router (no extra LLM hop) — AWS/GCP-style intent classification
 * without burning a model call on every message. Falls back to general.
 */
export function routeAgentIntent(
  message: string,
  persona: AssistantPersona
): { agentId: AgentId; reason: string; plan: string[] } {
  const q = message.toLowerCase();

  const rules: Array<{
    agentId: AgentId;
    test: RegExp;
    reason: string;
    plan: string[];
  }> = [
    {
      agentId: 'ops',
      test: /\b(litellm|probe|ops snapshot|fulfillment|infrastructure|node|provision|health|outage|admin desk)\b/i,
      reason: 'Ops / infrastructure keywords',
      plan: ['Probe or snapshot live state', 'Point to admin desk', 'Answer with honesty about gaps'],
    },
    {
      agentId: 'billing',
      test: /\b(invoice|billing|payment|razorpay|renew|order|gst|refund|credit note|subscription|plan price)\b/i,
      reason: 'Billing / order keywords',
      plan: ['Load live orders/invoices/services', 'Explain status in INR+GST terms', 'Escalate via support if stuck'],
    },
    {
      agentId: 'support',
      test: /\b(ticket|support|help me|broken|error|down|issue|incident|sla|macro)\b/i,
      reason: 'Support keywords',
      plan: ['Search macros/KB', 'Check services if signed in', 'Open ticket if requested'],
    },
    {
      agentId: 'sales',
      test: /\b(consult|demo|sales|buy|quote|enterprise|book|talk to|pricing for)\b/i,
      reason: 'Sales / consult keywords',
      plan: ['Summarize plans via registry', 'Share contact', 'Capture lead with consent'],
    },
    {
      agentId: 'knowledge',
      test: /\b(how (do|to)|what is|docs|kb|knowledge|guide|sop|runbook|explain|documentation)\b/i,
      reason: 'Knowledge / how-to keywords',
      plan: ['Search KB + product routes + SOPs', 'Cite live paths', 'Offer next step'],
    },
  ];

  for (const rule of rules) {
    if (!rule.test.test(q)) continue;
    const spec = specialistFor(rule.agentId);
    if (!spec.personas.includes(persona)) {
      // Soft-downgrade: sales→knowledge on portal, ops→support on non-admin, etc.
      if (persona === 'portal' && rule.agentId === 'ops') {
        return {
          agentId: 'support',
          reason: 'Ops intent downgraded for portal persona',
          plan: rule.plan,
        };
      }
      if (persona === 'marketing' && (rule.agentId === 'billing' || rule.agentId === 'ops')) {
        return {
          agentId: 'sales',
          reason: 'Billing/ops intent mapped to sales for anonymous visitors',
          plan: ['Explain public plans', 'Offer consult / contact'],
        };
      }
      if (persona !== 'marketing' && rule.agentId === 'sales') {
        return {
          agentId: 'billing',
          reason: 'Sales intent mapped to billing for signed-in users',
          plan: rule.plan,
        };
      }
      continue;
    }
    return { agentId: rule.agentId, reason: rule.reason, plan: rule.plan };
  }

  return {
    agentId: 'general',
    reason: 'No strong specialist signal',
    plan: ['Answer with available tools', 'Stay honest about unknowns'],
  };
}
