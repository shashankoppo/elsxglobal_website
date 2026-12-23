import { CONTACT } from '@/lib/contact';
import { PLAN_REGISTRY } from '@/lib/platform/plan-registry';
import type { AssistantTool } from '../types';
import { auditAssistantDirectWrite } from '../audit-write';

function paiseToInrLabel(paise: number): string {
  if (!Number.isFinite(paise) || paise < 0) return '—';
  return `₹${(paise / 100).toLocaleString('en-IN')}/mo`;
}

export const marketingTools: AssistantTool[] = [
  {
    personas: ['marketing', 'portal', 'admin'],
    definition: {
      type: 'function',
      function: {
        name: 'get_contact',
        description: 'Return canonical ELSxGlobal / VaultHost support and sales contact details.',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    execute: async () => ({
      ok: true,
      data: {
        company: CONTACT.company,
        email: CONTACT.email,
        phone: CONTACT.phone,
        whatsapp: CONTACT.whatsapp.url,
        website: CONTACT.website,
      },
    }),
  },
  {
    personas: ['marketing', 'portal', 'admin'],
    definition: {
      type: 'function',
      function: {
        name: 'list_public_plans',
        description:
          'Summarize active VaultHost plan ids, names, categories, and monthly INR prices from the plan registry (source of truth).',
        parameters: {
          type: 'object',
          properties: {
            category: {
              type: 'string',
              description: 'Optional category filter, e.g. ai_services, vps, shared_hosting',
            },
            limit: { type: 'number', description: 'Max plans to return (default 12, max 24)' },
          },
          additionalProperties: false,
        },
      },
    },
    execute: async (args) => {
      const category = typeof args.category === 'string' ? args.category.trim() : '';
      const limit = Math.min(24, Math.max(1, Number(args.limit) || 12));
      const rows = PLAN_REGISTRY.filter((p) => {
        if (p.is_active === false) return false;
        if (p.maturity === 'roadmap') return false;
        if (category && p.category !== category) return false;
        if (String(p.id).includes('free') && p.category === 'ai_services') return false;
        return true;
      })
        .slice(0, limit)
        .map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          monthly: paiseToInrLabel(p.price_monthly_paise),
          annual: p.price_annual_paise ? paiseToInrLabel(Math.round(p.price_annual_paise / 12)) + ' (avg)' : null,
        }));
      return { ok: true, data: { count: rows.length, plans: rows } };
    },
  },
  {
    personas: ['marketing'],
    definition: {
      type: 'function',
      function: {
        name: 'capture_consultation_lead',
        description:
          'Save a consultation lead when the visitor shares name and work email. Use only after they consent to be contacted.',
        parameters: {
          type: 'object',
          properties: {
            full_name: { type: 'string' },
            work_email: { type: 'string' },
            message: { type: 'string', description: 'Short summary of their ask' },
          },
          required: ['full_name', 'work_email'],
          additionalProperties: false,
        },
      },
    },
    execute: async (args, ctx) => {
      const full_name = String(args.full_name || '').trim().slice(0, 120);
      const work_email = String(args.work_email || '').trim().toLowerCase().slice(0, 180);
      const message = String(args.message || '').trim().slice(0, 2000);
      if (full_name.length < 2 || !work_email.includes('@')) {
        return { ok: false, error: 'Valid full_name and work_email are required.' };
      }
      const admin = ctx.supabaseAdmin as {
        from: (t: string) => {
          insert: (row: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>;
        };
      };
      const { error } = await admin.from('leads').insert({
        full_name,
        work_email,
        intent: 'assistant',
        source: 'assistant_marketing',
        message: message || null,
      });
      if (error) {
        return { ok: false, error: 'Could not save lead. Ask them to email support instead.' };
      }
      await auditAssistantDirectWrite({
        userId: ctx.userId,
        email: work_email,
        actionVerb: 'marketing.create_lead',
        resourceUri: 'marketing://lead/assistant',
        after: { source: 'assistant_marketing', saved: true },
      });
      try {
        const { syncLeadToOdoo } = await import('@/lib/odoo');
        void syncLeadToOdoo({
          full_name,
          work_email,
          intent: 'assistant',
          source: 'assistant_marketing',
          message,
        });
      } catch {
        /* odoo optional */
      }
      return {
        ok: true,
        data: {
          saved: true,
          next: `A human advisor will follow up. Support: ${CONTACT.email.support}`,
        },
      };
    },
  },
];
