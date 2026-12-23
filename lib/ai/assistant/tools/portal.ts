import type { AssistantTool } from '../types';
import { auditAssistantDirectWrite } from '../audit-write';

/** PostgREST client is untyped at the assistant boundary. */
type AnySb = {
  from: (t: string) => any; /* PostgREST builder — TODO: generated DB types */
};

export const portalTools: AssistantTool[] = [
  {
    personas: ['portal', 'admin'],
    requiresAuth: true,
    definition: {
      type: 'function',
      function: {
        name: 'list_my_services',
        description: 'List the signed-in customer hosting_services (id, plan, status, hostname).',
        parameters: {
          type: 'object',
          properties: { limit: { type: 'number' } },
          additionalProperties: false,
        },
      },
    },
    execute: async (args, ctx) => {
      if (!ctx.userId) return { ok: false, error: 'Sign in required.' };
      const limit = Math.min(25, Math.max(1, Number(args.limit) || 10));
      const sb = (ctx.supabaseAdmin || ctx.supabaseUser) as AnySb;
      const { data, error } = await sb
        .from('hosting_services')
        .select('id,plan_id,plan_name,status,hostname,created_at')
        .eq('user_id', ctx.userId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) return { ok: false, error: 'Could not load services.' };
      return { ok: true, data: { count: (data || []).length, services: data || [] } };
    },
  },
  {
    personas: ['portal', 'admin'],
    requiresAuth: true,
    definition: {
      type: 'function',
      function: {
        name: 'list_my_orders',
        description: 'List recent hosting_orders for the signed-in customer (status, plan, totals).',
        parameters: {
          type: 'object',
          properties: { limit: { type: 'number' } },
          additionalProperties: false,
        },
      },
    },
    execute: async (args, ctx) => {
      if (!ctx.userId) return { ok: false, error: 'Sign in required.' };
      const limit = Math.min(20, Math.max(1, Number(args.limit) || 8));
      const sb = ctx.supabaseAdmin as AnySb;
      const { data, error } = await sb
        .from('hosting_orders')
        .select('id,plan_id,status,payment_status,total,billing_cycle,created_at')
        .eq('user_id', ctx.userId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) return { ok: false, error: 'Could not load orders.' };
      return { ok: true, data: { count: (data || []).length, orders: data || [] } };
    },
  },
  {
    personas: ['portal'],
    requiresAuth: true,
    definition: {
      type: 'function',
      function: {
        name: 'open_support_ticket',
        description: 'Create a support ticket for the signed-in customer.',
        parameters: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            message: { type: 'string' },
            priority: { type: 'string', enum: ['low', 'medium', 'high'] },
          },
          required: ['title', 'message'],
          additionalProperties: false,
        },
      },
    },
    execute: async (args, ctx) => {
      if (!ctx.userId) return { ok: false, error: 'Sign in required.' };
      const title = String(args.title || '').trim();
      const message = String(args.message || '').trim();
      const priority = String(args.priority || 'medium').trim() || 'medium';
      if (title.length < 3 || message.length < 8) {
        return { ok: false, error: 'Title (≥3) and message (≥8 chars) required.' };
      }
      const sb = ctx.supabaseAdmin as AnySb;
      let { data, error } = await sb
        .from('support_tickets')
        .insert({
          user_id: ctx.userId,
          user_email: ctx.email,
          title,
          message,
          priority,
          status: 'open',
        })
        .select('id,title,status,created_at')
        .single();

      if (error) {
        const retry = await sb
          .from('support_tickets')
          .insert({
            user_id: ctx.userId,
            user_email: ctx.email,
            subject: title,
            description: message,
            priority,
            status: 'open',
          })
          .select('id,subject,status,created_at')
          .single();
        data = retry.data;
        error = retry.error;
      }

      if (error || !data) return { ok: false, error: 'Ticket create failed.' };
      await auditAssistantDirectWrite({
        userId: ctx.userId,
        email: ctx.email,
        actionVerb: 'support.create_ticket',
        resourceUri: `support://ticket/${(data as { id?: string }).id || 'unknown'}`,
        after: { id: (data as { id?: string }).id, status: (data as { status?: string }).status },
      });
      return { ok: true, data: { ticket: data, href: '/portal/support' } };
    },
  },
  {
    personas: ['portal', 'admin'],
    requiresAuth: true,
    definition: {
      type: 'function',
      function: {
        name: 'list_my_invoices',
        description: 'List recent hosting_invoices for the signed-in customer.',
        parameters: {
          type: 'object',
          properties: { limit: { type: 'number' } },
          additionalProperties: false,
        },
      },
    },
    execute: async (args, ctx) => {
      if (!ctx.userId) return { ok: false, error: 'Sign in required.' };
      const limit = Math.min(20, Math.max(1, Number(args.limit) || 8));
      const sb = ctx.supabaseAdmin as AnySb;
      const { data, error } = await sb
        .from('hosting_invoices')
        .select('id,invoice_number,status,total,currency,due_date,created_at')
        .eq('user_id', ctx.userId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) {
        const retry = await sb
          .from('hosting_invoices')
          .select('id,status,amount,created_at')
          .eq('user_id', ctx.userId)
          .order('created_at', { ascending: false })
          .limit(limit);
        if (retry.error) return { ok: false, error: 'Could not load invoices.' };
        return { ok: true, data: { count: (retry.data || []).length, invoices: retry.data || [] } };
      }
      return { ok: true, data: { count: (data || []).length, invoices: data || [] } };
    },
  },
];
