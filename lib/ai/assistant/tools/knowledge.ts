import { searchKnowledgeBase } from '@/lib/ai/agents/knowledge';
import { PRODUCT_ROUTES, searchProductRoutes } from '@/lib/ai/agents/product-routes';
import type { AssistantTool } from '../types';

type AnySb = {
  from: (t: string) => any; /* PostgREST — TODO: generated types */
};

export const knowledgeTools: AssistantTool[] = [
  {
    personas: ['marketing', 'portal', 'admin'],
    definition: {
      type: 'function',
      function: {
        name: 'list_product_routes',
        description:
          'Return live ELSxGlobal / VaultHost paths and click-steps for signup, login, pricing, KB, portal, and admin desks.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            limit: { type: 'number' },
          },
          additionalProperties: false,
        },
      },
    },
    execute: async (args, ctx) => {
      const query = String(args.query || '').trim();
      const limit = Number(args.limit) || 5;
      const hits = query
        ? searchProductRoutes(query, { persona: ctx.persona, limit })
        : PRODUCT_ROUTES.filter((r) => r.audience === 'public' || r.audience === ctx.persona || ctx.persona === 'admin').slice(0, limit);
      return {
        ok: true,
        data: {
          count: hits.length,
          routes: hits.map((r) => ({
            id: r.id,
            title: r.title,
            href: r.href,
            steps: r.steps,
          })),
        },
      };
    },
  },
  {
    personas: ['marketing', 'portal', 'admin'],
    definition: {
      type: 'function',
      function: {
        name: 'search_knowledge',
        description:
          'Search VaultHost / ELSxGlobal knowledge-base articles (titles, excerpts, tags). Use before inventing product how-tos.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            limit: { type: 'number' },
          },
          required: ['query'],
          additionalProperties: false,
        },
      },
    },
    execute: async (args, ctx) => {
      const query = String(args.query || '').trim();
      if (query.length < 2) return { ok: false, error: 'query required' };
      const hits = searchKnowledgeBase(query, Number(args.limit) || 5, ctx.persona);
      return {
        ok: true,
        data: {
          count: hits.length,
          articles: hits.map((h) => ({
            slug: h.id,
            title: h.title,
            excerpt: h.excerpt,
            href: h.href,
            score: h.score,
          })),
        },
      };
    },
  },
  {
    personas: ['portal', 'admin'],
    requiresAuth: true,
    definition: {
      type: 'function',
      function: {
        name: 'search_support_macros',
        description: 'Search staff support macros for reusable reply templates.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            limit: { type: 'number' },
          },
          required: ['query'],
          additionalProperties: false,
        },
      },
    },
    execute: async (args, ctx) => {
      const query = String(args.query || '').trim().toLowerCase();
      const limit = Math.min(10, Math.max(1, Number(args.limit) || 5));
      const sb = ctx.supabaseAdmin as AnySb;
      const { data, error } = await sb
        .from('support_macros')
        .select('id,title,body,category,updated_at')
        .order('updated_at', { ascending: false })
        .limit(40);
      if (error) return { ok: false, error: 'Could not load macros.' };
      const rows = (data || [])
        .filter((m: Record<string, unknown>) => {
          const blob = `${m.title || ''} ${m.body || ''} ${m.category || ''}`.toLowerCase();
          return !query || blob.includes(query) || query.split(/\s+/).some((t) => t && blob.includes(t));
        })
        .slice(0, limit)
        .map((m: Record<string, unknown>) => ({
          id: m.id,
          title: m.title,
          category: m.category,
          bodyPreview: String(m.body || '').slice(0, 400),
        }));
      return { ok: true, data: { count: rows.length, macros: rows } };
    },
  },
  {
    personas: ['admin', 'portal'],
    definition: {
      type: 'function',
      function: {
        name: 'list_platform_sops',
        description: 'List platform SOP / runbook titles and kb_slug links from the control plane.',
        parameters: {
          type: 'object',
          properties: { limit: { type: 'number' } },
          additionalProperties: false,
        },
      },
    },
    execute: async (args, ctx) => {
      const limit = Math.min(20, Math.max(1, Number(args.limit) || 10));
      const sb = ctx.supabaseAdmin as AnySb;
      const { data, error } = await sb
        .from('platform_sops')
        .select('id,title,slug,kb_slug,category,updated_at')
        .order('updated_at', { ascending: false })
        .limit(limit);
      if (error) {
        return {
          ok: true,
          data: {
            count: 0,
            sops: [],
            note: 'SOP table unavailable; use search_knowledge instead.',
          },
        };
      }
      return {
        ok: true,
        data: {
          count: (data || []).length,
          sops: (data || []).map((s: Record<string, unknown>) => ({
            id: s.id,
            title: s.title,
            slug: s.slug,
            kb_slug: s.kb_slug,
            category: s.category,
            href: s.kb_slug ? `/vaulthost/kb/${s.kb_slug}` : null,
          })),
        },
      };
    },
  },
];
