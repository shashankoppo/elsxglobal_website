import { KB_ARTICLES } from '@/lib/content/kb-articles';
import { KB_STEP_GUIDES } from '@/lib/content/kb-steps';
import { searchProductRoutes, type ProductRoute } from './product-routes';

export type KnowledgeHit = {
  source: 'kb' | 'sop' | 'route' | 'steps';
  id: string;
  title: string;
  excerpt: string;
  href?: string;
  score: number;
};

function scoreText(query: string, hay: string): number {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9+]+/i)
    .filter((t) => t.length > 2);
  if (!tokens.length) return 0;
  const h = hay.toLowerCase();
  let score = 0;
  for (const t of tokens) {
    if (h.includes(t)) score += 1;
  }
  return score;
}

function routeToHit(route: ProductRoute, score: number): KnowledgeHit {
  return {
    source: 'route',
    id: route.id,
    title: route.title,
    excerpt: route.steps.join(' '),
    href: route.href,
    score,
  };
}

/** Lexical retrieval over KB titles, step guides, and live product routes. */
export function searchKnowledgeBase(
  query: string,
  limit = 5,
  persona: 'marketing' | 'portal' | 'admin' = 'marketing'
): KnowledgeHit[] {
  const q = String(query || '').trim();
  if (q.length < 2) return [];

  const articleHits: KnowledgeHit[] = KB_ARTICLES.map((a) => {
    const steps = KB_STEP_GUIDES.find((g) => g.slug === a.slug);
    const blob = `${a.title} ${a.excerpt} ${a.tags.join(' ')} ${a.categoryLabel} ${steps?.problem || ''} ${(steps?.steps || []).join(' ')}`;
    return {
      source: (steps ? 'steps' : 'kb') as KnowledgeHit['source'],
      id: a.slug,
      title: a.title,
      excerpt: steps ? `${a.excerpt} Steps: ${steps.steps.slice(0, 3).join(' ')}` : a.excerpt,
      href: `/vaulthost/kb/${a.slug}`,
      score: scoreText(q, blob),
    };
  }).filter((h) => h.score >= 2);

  const routeHits = searchProductRoutes(q, { persona, limit: 4 }).map((route, idx) =>
    routeToHit(route, 6 - idx)
  );

  return [...routeHits, ...articleHits]
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(8, Math.max(1, limit)));
}

export function formatKnowledgeForPrompt(hits: KnowledgeHit[]): string {
  if (!hits.length) return '';
  const lines = hits.map(
    (h, i) =>
      `${i + 1}. [${h.source}] ${h.title} (${h.id})${h.href ? ` → ${h.href}` : ''}\n   ${h.excerpt}`
  );
  return (
    `Grounding pack (cite ids and live paths; do not invent certifications, metrics, or unpublished procedures):\n` +
    lines.join('\n')
  );
}
