import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  QUEUE_MESSAGE_META_SELECT,
  QUEUE_STAFF_SELECT,
  aggregateMessageStats,
  brokerProbeLabel,
  mapAdminMessageMeta,
  mapAdminQueue,
  queueMatchesQuery,
  queuesInventoryEmptyCopy,
  staffMessagesCopy,
  staffQueuesBackendCopy,
  staffSafeQueueRow,
  stripQueueSecrets,
  summarizeQueues,
} from '@/lib/admin/queuesDesk';

const ROOT = process.cwd();
const idleProbe = { configured: false, reachable: false, loopback: false };

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin queues desk', () => {
  it('maps stored inventory without payloads, dummy queues, or a live fleet', () => {
    const queue = mapAdminQueue(
      {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222',
        name: 'invoice-jobs',
        durable: true,
        max_length: 50000,
        dlx_name: 'invoice-dlq',
        rabbitmq_queue_name: 'vh.invoice-jobs',
        status: 'active',
        created_at: '2026-12-01T00:00:00.000Z',
        body: 'sk_live_customer_secret_value',
      },
      idleProbe,
      'owner@example.com',
      2,
      '2026-12-02T00:00:00.000Z',
    );
    expect(queue.ownerEmail).toBe('owner@example.com');
    expect(queue.name).toBe('invoice-jobs');
    expect(queue.maxLength).toBe(50000);
    expect(queue.deadLetterQueue).toBe('invoice-dlq');
    expect(queue.inventoryStatusLabel).toBe('Broker name recorded');
    expect(queue.brokerProbeLabel).toBe('Broker not attached');
    expect(queue.exactlyOnce).toBeNull();
    expect(queue.consumerLag).toBeNull();
    expect(JSON.stringify(queue)).not.toMatch(/sk_live_customer_secret_value|body|payload/i);
    expect(queue).not.toHaveProperty('body');
  });

  it('searches across owner email, tenant, queue name, and failed-queue without indexing payloads', () => {
    const queue = mapAdminQueue(
      {
        id: 'abcd',
        name: 'checkout-jobs',
        user_id: 'tenant-9',
        dlx_name: 'checkout-dlq',
        max_length: 1000,
        status: 'paused',
      },
      idleProbe,
      'buyer@example.com',
    );
    expect(queueMatchesQuery(queue, 'buyer@')).toBe(true);
    expect(queueMatchesQuery(queue, 'tenant-9')).toBe(true);
    expect(queueMatchesQuery(queue, 'checkout-jobs')).toBe(true);
    expect(queueMatchesQuery(queue, 'checkout-dlq')).toBe(true);
    expect(queueMatchesQuery(queue, 'on-secret-value')).toBe(false);
    expect(queueMatchesQuery(queue, 'missing')).toBe(false);
  });

  it('strips secrets and keeps payloads off the staff select', () => {
    const cleaned = stripQueueSecrets({
      name: 'invoice-jobs',
      body: 'hidden-payload',
      payload: { token: 'tok' },
      api_key: 'tok',
      user_id: 'u1',
    });
    expect(cleaned).toEqual({ name: 'invoice-jobs', user_id: 'u1' });
    expect(QUEUE_STAFF_SELECT).not.toMatch(/body|payload|password|secret|token|hash/i);
    expect(QUEUE_MESSAGE_META_SELECT).toMatch(/queue_id|created_at/);
    expect(QUEUE_MESSAGE_META_SELECT).not.toMatch(/\bbody\b|\bpayload\b|password|secret|token|hash/i);
    expect(staffSafeQueueRow({ name: 'invoice-jobs', body: 'hidden', api_key: 'tok' })).toEqual({ name: 'invoice-jobs' });
    const meta = mapAdminMessageMeta({
      id: 'm1',
      created_at: '2026-12-02T00:00:00.000Z',
      body: 'sk_live_customer_secret_value',
    });
    expect(meta.id).toBe('m1');
    expect(JSON.stringify(meta)).not.toMatch(/sk_live_customer_secret_value|body/i);
  });

  it('keeps empty inventory distinct from a failed load and does not invent dummy queues', () => {
    expect(queuesInventoryEmptyCopy(false)).toMatchObject({
      title: 'No queues',
      hint: 'Empty is correct — nothing is simulated.',
    });
    expect(queuesInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(queuesInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizeQueues([])).toMatchObject({ queues: 0, recorded: 0, paused: 0, storedMessages: null });
    expect(staffMessagesCopy(true, 0).detail).toMatch(/still not published/);
    expect(staffMessagesCopy(false, 0).detail).toMatch(/does not invent/);
  });

  it('reports broker probe honesty without exactly-once or a live fleet', () => {
    const absent = staffQueuesBackendCopy(idleProbe);
    expect(absent.fleet).toBe(false);
    expect(absent.exactlyOnce).toBe(false);
    expect(absent.detail).toMatch(/does not invent exactly-once delivery or a live queue fleet/);
    expect(absent.detail).toMatch(/Publish, consume, and purge stay unavailable/);
    const loopback = staffQueuesBackendCopy({ configured: true, reachable: true, loopback: true });
    expect(loopback.fleet).toBe(false);
    expect(loopback.detail).toMatch(/not a live queue fleet/);
    expect(brokerProbeLabel(idleProbe)).toBe('Broker not attached');
    const stats = aggregateMessageStats([
      { queue_id: 'q1', created_at: '2026-12-01T00:00:00.000Z', body: 'hidden' },
      { queue_id: 'q1', created_at: '2026-12-03T00:00:00.000Z' },
    ]);
    expect(stats.get('q1')).toMatchObject({ messageCount: 2, lastMessageAt: '2026-12-03T00:00:00.000Z' });
  });

  it('keeps the staff desk session-gated and inventory-only', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/queues/page.tsx');
    const desk = read('app/admin/components/queues-desk.tsx');
    const customerQueues = read('lib/cloud/http/queues.ts');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-queues-inventory/);
    expect(adminRoute).toMatch(/QUEUES_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/Queues inventory could not be loaded/);
    expect(adminRoute).toMatch(/QUEUE_STAFF_SELECT/);
    expect(adminRoute).toMatch(/QUEUE_MESSAGE_META_SELECT/);
    expect(adminPage).toMatch(/QueuesDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(desk).toMatch(/list-queues-inventory/);
    expect(desk).toMatch(/queuesInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).not.toMatch(/Play\/Pause|Raw row JSON|exactly-once delivery fleet|delivery state/i);
    expect(customerQueues).toMatch(/QUEUE_MESSAGE_TABLE/);
    expect(customerQueues).toMatch(/action === 'consume'/);
    expect(canPerformAdminAction('ops_admin', 'list-queues-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-queues-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-queues-inventory')).toBe(false);
  });
});
