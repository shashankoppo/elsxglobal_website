import { describe, expect, it } from 'vitest';
import { routeAgentIntent } from '@/lib/ai/agents/router';

describe('routeAgentIntent', () => {
  it('routes billing keywords for portal', () => {
    const r = routeAgentIntent('Show my latest invoice and GST total', 'portal');
    expect(r.agentId).toBe('billing');
    expect(r.plan.length).toBeGreaterThan(0);
  });

  it('routes ops for admin LiteLLM probe', () => {
    const r = routeAgentIntent('Please probe LiteLLM and give ops snapshot', 'admin');
    expect(r.agentId).toBe('ops');
  });

  it('downgrades ops intent on portal to support', () => {
    const r = routeAgentIntent('Check infrastructure node health and fulfillment', 'portal');
    expect(r.agentId).toBe('support');
  });

  it('routes sales consult for marketing', () => {
    const r = routeAgentIntent('I want to book a consultation with sales', 'marketing');
    expect(r.agentId).toBe('sales');
  });

  it('routes knowledge how-to', () => {
    const r = routeAgentIntent('How do I use the TypeScript SDK?', 'marketing');
    expect(r.agentId).toBe('knowledge');
  });
});
