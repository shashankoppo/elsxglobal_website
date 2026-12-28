import { describe, expect, it } from 'vitest';
import { collectAdminNotificationDrafts } from '@/lib/admin/notifications';

function chain(result: { data?: unknown; error?: unknown }) {
  const api: Record<string, unknown> = {};
  const self = () => api;
  api.select = self;
  api.eq = self;
  api.in = self;
  api.order = self;
  api.limit = self;
  api.maybeSingle = async () => result;
  api.then = (resolve: (value: unknown) => unknown) => resolve(result);
  return api;
}

describe('admin notification collector', () => {
  it('turns live payment failures and SLA rows into actionable drafts', async () => {
    const admin = {
      from(table: string) {
        if (table === 'hosting_orders') {
          return chain({ data: [{ id: 'ord-1', user_email: 'a@b.c', plan_name: 'VPS', status: 'payment_failed' }] });
        }
        if (table === 'support_tickets') {
          return chain({
            data: [{
              id: 't1',
              subject: 'Down',
              priority: 'urgent',
              status: 'open',
              created_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
              first_response_at: null,
              resolved_at: null,
            }],
          });
        }
        return chain({ data: [] });
      },
    };
    const drafts = await collectAdminNotificationDrafts(admin as never);
    expect(drafts.some((row) => row.event_key === 'billing.payment_failed.ord-1' && row.href.includes('/admin/orders/'))).toBe(true);
    expect(drafts.some((row) => row.type === 'sla_breach' && row.href.includes('/admin/tickets/'))).toBe(true);
  });
});
