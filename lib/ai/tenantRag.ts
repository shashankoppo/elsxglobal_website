/**
 * Tenant-isolated retrieval over documents the caller stored.
 * Uses embeddings when the gateway probe succeeds; otherwise lexical over those documents.
 * Does not invent documents, KB articles, or product-route neighbors.
 */

import { LiteLLMClient } from '@/lib/ai/litellm';
import type { KnowledgeHit } from '@/lib/ai/agents/knowledge';

export type TenantRagResult = {
  mode: 'vector' | 'lexical';
  note: string;
  hits: KnowledgeHit[];
  gatewayOperational: boolean;
  gatewayDetail: string;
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

function scoreText(query: string, hay: string): number {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9+]+/i)
    .filter((token) => token.length > 1);
  if (!tokens.length) return 0;
  const text = hay.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (text.includes(token)) score += 1;
  }
  return score;
}

function lexicalTenantHits(
  query: string,
  tenantId: string,
  docs: Array<{ id: string; title: string; body: string }>,
): KnowledgeHit[] {
  return docs
    .map((doc) => ({
      source: 'kb' as const,
      id: `${tenantId}:${doc.id}`,
      title: doc.title,
      excerpt: doc.body.slice(0, 240),
      score: scoreText(query, `${doc.title} ${doc.body}`),
    }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

async function probeGateway(): Promise<{ operational: boolean; detail: string }> {
  try {
    const litellm = new LiteLLMClient();
    const probe = await litellm.probeRuntime();
    if (probe.ok && probe.configured && probe.reachable && probe.authenticated) {
      return {
        operational: true,
        detail: probe.message || 'Gateway runtime answered the live probe.',
      };
    }
    return {
      operational: false,
      detail: probe.message || 'Gateway probe has not succeeded.',
    };
  } catch (error: unknown) {
    return {
      operational: false,
      detail: error instanceof Error ? error.message : 'Gateway probe failed.',
    };
  }
}

export async function retrieveTenantKnowledge(opts: {
  query: string;
  tenantId: string;
  documents?: Array<{ id: string; title: string; body: string }>;
}): Promise<TenantRagResult> {
  const query = String(opts.query || '').trim();
  const tenantDocs = (opts.documents || []).filter((doc) => doc.id && doc.body);
  const gateway = await probeGateway();

  if (!tenantDocs.length) {
    return {
      mode: 'lexical',
      note: 'This tenant has no stored documents. Hits stay empty.',
      hits: [],
      gatewayOperational: gateway.operational,
      gatewayDetail: gateway.detail,
    };
  }

  const lexical = lexicalTenantHits(query, opts.tenantId, tenantDocs);

  if (!gateway.operational) {
    return {
      mode: 'lexical',
      note: `Gateway probe did not succeed (${gateway.detail}). Vector retrieval stayed closed. Lexical retrieval used documents stored on this tenant.`,
      hits: lexical,
      gatewayOperational: false,
      gatewayDetail: gateway.detail,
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
        note: 'Embeddings helper did not return vectors. Lexical retrieval used documents stored on this tenant.',
        hits: lexical,
        gatewayOperational: true,
        gatewayDetail: gateway.detail,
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
        note: 'Vector retrieval returned no tenant hits. Lexical retrieval used documents stored on this tenant.',
        hits: lexical,
        gatewayOperational: true,
        gatewayDetail: gateway.detail,
      };
    }
    return {
      mode: 'vector',
      note: 'Tenant-isolated vector retrieval over stored documents.',
      hits: ranked,
      gatewayOperational: true,
      gatewayDetail: gateway.detail,
    };
  } catch {
    return {
      mode: 'lexical',
      note: 'Embeddings helper failed. Lexical retrieval used documents stored on this tenant.',
      hits: lexical,
      gatewayOperational: true,
      gatewayDetail: gateway.detail,
    };
  }
}
