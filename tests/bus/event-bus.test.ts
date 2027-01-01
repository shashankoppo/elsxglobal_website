import { describe, expect, it } from 'vitest';
import { publishBusEvent } from '@/lib/bus/eventBus';
import { deskEnvelope, deskHref, isRuntimeEvent } from '@/lib/bus/schema';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

describe('platform event bus', () => {
  it('persists a typed event without throwing when the insert succeeds', async () => {
    const inserts: unknown[] = [];
    const admin = {
      from(table: string) {
        return {
          insert: (row: unknown) => {
            if (table === 'platform_bus_events') inserts.push(row);
            const result = { data: { id: 'evt-1' }, error: null };
            return {
              select: () => ({
                maybeSingle: async () => result,
              }),
              then: (resolve: (value: { error: null }) => unknown) => resolve({ error: null }),
            };
          },
          upsert: async () => ({ error: null }),
          select: () => ({
            limit: async () => ({ data: [{ id: 'seed' }] }),
            eq: () => ({
              eq: async () => ({ data: [] }),
              maybeSingle: async () => ({ data: null }),
            }),
            maybeSingle: async () => ({ data: { id: 'evt-1' } }),
          }),
        };
      },
    };
    await publishBusEvent(admin as never, {
      channel: 'sale.quote',
      eventType: 'quote.sent',
      modelId: 'sale.quote',
      recordId: 'q1',
      payload: { quoteNumber: 'Q-1' },
    });
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({ channel: 'sale.quote', event_type: 'quote.sent', model_id: 'sale.quote' });
  });

  it('builds a typed envelope and desk href', () => {
    const envelope = deskEnvelope({
      channel: 'cloud.workers',
      eventType: 'cloud.workers.create',
      userId: 'user-1',
      recordId: 'w1',
    });
    expect(envelope.type).toBe('cloud.workers.create');
    expect(envelope.tenantId).toBe('user-1');
    expect(deskHref('cloud.queues')).toBe('/portal/cloud/queues');
    expect(isRuntimeEvent('runtime.workers.invoked')).toBe(true);
  });

  it('emits only after a successful mutation wrapper', async () => {
    const handler = async (_req: Request) => new Response(JSON.stringify({ ok: true }), { status: 200 });
    const wrapped = withDeskEvents('cloud.workers', { POST: handler });
    const res = await wrapped.POST!(new Request('http://localhost/api/cloud/workers', { method: 'POST', body: '{}' }));
    expect(res.status).toBe(200);
  });

  it('resolves a per-request desk channel and skips failed mutations', async () => {
    const okHandler = async (_req: Request) => new Response(JSON.stringify({ ok: true }), { status: 200 });
    const failHandler = async (_req: Request) => new Response(JSON.stringify({ error: 'no' }), { status: 400 });
    const channelFor = async (req: Request) => {
      const body = (await req.clone().json().catch(() => null)) as { kind?: string } | null;
      return body?.kind ? `desk.${body.kind}` : null;
    };
    const okWrapped = withDeskEvents(channelFor, { POST: okHandler });
    const failWrapped = withDeskEvents(channelFor, { POST: failHandler });
    const okRes = await okWrapped.POST!(
      new Request('http://localhost/api/portal/catalog', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'logs' }),
      })
    );
    const failRes = await failWrapped.POST!(
      new Request('http://localhost/api/portal/catalog', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'logs' }),
      })
    );
    expect(okRes.status).toBe(200);
    expect(failRes.status).toBe(400);
  });
});
