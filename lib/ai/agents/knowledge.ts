import { KB_ARTICLES } from '@/app/(vaulthost)/vaulthost/kb/kb-data';

export type KnowledgeHit = {
  source: 'kb' | 'sop';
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

/** Lexical KB retrieval — no vector DB required; honest grounding for agents. */
export function searchKnowledgeBase(query: string, limit = 5): KnowledgeHit[] {
  const q = String(query || '').trim();
  if (q.length < 2) return [];

  const hits: KnowledgeHit[] = KB_ARTICLES.map((a) => {
    const blob = `${a.title} ${a.excerpt} ${a.tags.join(' ')} ${a.categoryLabel}`;
    return {
      source: 'kb' as const,
      id: a.slug,
      title: a.title,
      excerpt: a.excerpt,
      href: `/vaulthost/kb/${a.slug}`,
      score: scoreText(q, blob),
    };
  })
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(8, Math.max(1, limit)));

  return hits;
}

export function formatKnowledgeForPrompt(hits: KnowledgeHit[]): string {
  if (!hits.length) return '';
  const lines = hits.map(
    (h, i) =>
      `${i + 1}. [${h.source}] ${h.title} (${h.id})${h.href ? ` → ${h.href}` : ''}\n   ${h.excerpt}`
  );
  return (
    `Grounding pack (use only if relevant; cite ids; do not invent beyond this):\n` + lines.join('\n')
  );
}
