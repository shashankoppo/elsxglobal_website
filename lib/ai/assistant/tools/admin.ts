import type { AssistantTool } from '../types';

type AnySb = {
  from: (t: string) => any; /* PostgREST builder — TODO: generated DB types */
};

export const adminTools: AssistantTool[] = [
  {
    personas: ['admin'],
    requiresAuth: true,
    requiresAdmin: true,
    definition: {
      type: 'function',
      function: {
        name: 'probe_litellm',
        description: 'Run the LiteLLM reachability + master-key auth probe used by Admin → Provisioning.',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    execute: async (_args, ctx) => {
      const sb = ctx.supabaseAdmin as AnySb;
      const { data: cfg } = await sb.from('provisioning_settings').select('*').eq('id', 1).maybeSingle();
      const { probeLiteLLM } = await import('@/lib/ai/litellmConfig');
      const result = await probeLiteLLM((cfg || {}) as Record<string, unknown>);
      return {
        ok: true,
        data: {
          ok: result.ok,
          reachable: result.reachable,
          authenticated: result.authenticated,
          statusCode: result.statusCode,
          message: result.message,
          modelsSample: result.modelsSample || [],
        },
      };
    },
  },
  {
    personas: ['admin'],
    requiresAuth: true,
    requiresAdmin: true,
    definition: {
      type: 'function',
      function: {
        name: 'get_ops_snapshot',
        description:
          'Read-only ops snapshot: open ticket count, recent order counts by status, fulfillment mode env.',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    execute: async (_args, ctx) => {
      const sb = ctx.supabaseAdmin as AnySb;
      const [tickets, orders] = await Promise.all([
        sb.from('support_tickets').select('id', { count: 'exact', head: true }).eq('status', 'open'),
        sb
          .from('hosting_orders')
          .select('id,status,payment_status,created_at')
          .order('created_at', { ascending: false })
          .limit(15),
      ]);
      const statusCounts: Record<string, number> = {};
      for (const row of orders.data || []) {
        const s = String(row.status || 'unknown');
        statusCounts[s] = (statusCounts[s] || 0) + 1;
      }
      return {
        ok: true,
        data: {
          openTickets: tickets.count ?? null,
          recentOrdersSample: (orders.data || []).length,
          recentStatusCounts: statusCounts,
          fulfillmentMode: process.env.FULFILLMENT_MODE || 'manual',
          note: 'Auto fulfillment only runs with FULFILLMENT_MODE=auto and healthy infrastructure_nodes.',
        },
      };
    },
  },
  {
    personas: ['admin'],
    requiresAuth: true,
    requiresAdmin: true,
    definition: {
      type: 'function',
      function: {
        name: 'list_admin_desks',
        description: 'List key admin console paths for common ops tasks.',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    execute: async () => ({
      ok: true,
      data: {
        desks: [
          { href: '/admin/settings-provisioning/', task: 'LiteLLM / MinIO / FRP credentials + Test Connection' },
          { href: '/admin/ai-governance/', task: 'AI Gateway probe + sync models inventory' },
          { href: '/admin/orders/', task: 'Orders desk / bulk actions' },
          { href: '/admin/tickets/', task: 'Support tickets' },
          { href: '/admin/approval-queue/', task: 'Action Gateway approvals' },
          { href: '/admin/settings-nodes/', task: 'Infrastructure nodes / fulfillment plane' },
        ],
      },
    }),
  },
  {
    personas: ['admin'],
    requiresAuth: true,
    requiresAdmin: true,
    definition: {
      type: 'function',
      function: {
        name: 'list_recent_leads',
        description: 'List recent marketing leads (name, email, source, created_at).',
        parameters: {
          type: 'object',
          properties: { limit: { type: 'number' } },
          additionalProperties: false,
        },
      },
    },
    execute: async (args, ctx) => {
      const limit = Math.min(25, Math.max(1, Number(args.limit) || 10));
      const sb = ctx.supabaseAdmin as AnySb;
      const { data, error } = await sb
        .from('leads')
        .select('id,full_name,work_email,intent,source,created_at')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) return { ok: false, error: 'Could not load leads.' };
      return {
        ok: true,
        data: {
          count: (data || []).length,
          leads: (data || []).map((row: Record<string, unknown>) => ({
            id: row.id,
            name: row.full_name,
            email: row.work_email,
            intent: row.intent,
            source: row.source,
            created_at: row.created_at,
          })),
        },
      };
    },
  },
];
