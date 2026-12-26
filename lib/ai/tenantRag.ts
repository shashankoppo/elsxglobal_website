/**
 * Tenant-isolated retrieval. Uses embeddings when LiteLLM answers; otherwise lexical.
 * Does not invent documents or traffic.
 */

import { LiteLLMClient } from '@/lib/ai/litellm';
import { searchKnowledgeBase, type KnowledgeHit } from '@/lib/ai/agents/knowledge';

export type TenantRagResult = {
  mode: 'vector' | 'lexical';
  note: string;
  hits: KnowledgeHit[];
};

function cosine(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export async function retrieveTenantKnowledge(opts: {
  query: string;
  tenantId: string;
  documents?: Array<{ id: string; title: string; body: string }>;
}): Promise<TenantRagResult> {
  const query = String(opts.query || '').trim();
  const tenantDocs = (opts.documents || []).filter((doc) => doc.id && doc.body);
  const lexical = searchKnowledgeBase(query, 5, 'portal');

  if (!process.env.LITELLM_BASE_URL || !tenantDocs.length) {
    return {
      mode: 'lexical',
      note: 'Embeddings are unavailable or this tenant has no stored documents. Lexical retrieval was used.',
      hits: lexical,
    };
  }

  try {
    const litellm = new LiteLLMClient();
    const embedded = await litellm.embed('text-embedding-3-small', [query, ...tenantDocs.map((d) => d.body.slice(0, 2000))]);
    const vectors = (embedded.data?.data || []) as Array<{ embedding?: number[] }>;
    const queryVec = vectors[0]?.embedding;
    if (!embedded.success || !queryVec) {
      return {
        mode: 'lexical',
        note: 'Embeddings helper did not return vectors. Lexical retrieval was used.',
        hits: lexical,
      };
    }
    const ranked = tenantDocs
      .map((doc, idx) => ({
        source: 'kb' as const,
        id: `${opts.tenantId}:${doc.id}`,
        title: doc.title,
        excerpt: doc.body.slice(0, 240),
        score: cosine(queryVec, vectors[idx + 1]?.embedding || []),
      }))
      .filter((hit) => hit.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    if (!ranked.length) {
      return {
        mode: 'lexical',
        note: 'Vector retrieval returned no tenant hits. Lexical retrieval was used.',
        hits: lexical,
      };
    }
    return {
      mode: 'vector',
      note: 'Tenant-isolated vector retrieval.',
      hits: ranked,
    };
  } catch {
    return {
      mode: 'lexical',
      note: 'Embeddings helper failed. Lexical retrieval was used.',
      hits: lexical,
    };
  }
}
