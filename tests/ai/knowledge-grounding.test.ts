import { describe, expect, it } from 'vitest';
import { searchKnowledgeBase } from '@/lib/ai/agents/knowledge';
import { searchProductRoutes } from '@/lib/ai/agents/product-routes';
import { filterToolsForAutonomy, getAutonomyPolicy } from '@/lib/ai/agents/autonomy';

describe('agent grounding + autonomy', () => {
  it('finds the live signup route for a how-to ask', () => {
    const routes = searchProductRoutes('give me links and step by step signup guide', {
      persona: 'marketing',
    });
    expect(routes.some((r) => r.href === '/portal/signup')).toBe(true);

    const hits = searchKnowledgeBase('give me links and step by step signup guide', 5, 'marketing');
    expect(hits.some((h) => h.href === '/portal/signup' || h.id === 'create-vaulthost-account')).toBe(
      true
    );
  });

  it('allows ticket writes in Assist mode', () => {
    const names = filterToolsForAutonomy(
      ['search_knowledge', 'open_support_ticket', 'list_product_routes'],
      getAutonomyPolicy('assist')
    );
    expect(names).toContain('open_support_ticket');
    expect(names).toContain('list_product_routes');
  });
});
