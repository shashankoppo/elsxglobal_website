import { describe, expect, it } from 'vitest';
import {
  BROKER_ABSENT,
  catalogPlans,
  inventoryStatus,
  inventoryStatusLabel,
  messagePreview,
  messagesCopy,
  recordedBrokerName,
  runtimeStatusLabel,
  sanitizeDeadLetterName,
  sanitizeDurable,
  sanitizeMaxLength,
  sanitizeQueueName,
} from '@/lib/queues/inventory';
import { getPlan } from '@/lib/platform/plan-registry';

describe('queues inventory', () => {
  it('normalizes queue names and rejects unsafe identifiers', () => {
    expect(sanitizeQueueName('Invoice Jobs')).toBe('invoice-jobs');
    expect(sanitizeQueueName('email_notifications')).toBe('email-notifications');
    expect(sanitizeQueueName('a')).toBeNull();
    expect(sanitizeQueueName('../etc')).toBeNull();
    expect(sanitizeQueueName('queue/name')).toBeNull();
  });

  it('validates optional dead-letter names, durability, and max length', () => {
    expect(sanitizeDeadLetterName('')).toBeUndefined();
    expect(sanitizeDeadLetterName('invoice-dlq')).toBe('invoice-dlq');
    expect(sanitizeDeadLetterName('../dlq')).toBeNull();
    expect(sanitizeDurable(false)).toBe(false);
    expect(sanitizeDurable(undefined)).toBe(true);
    expect(sanitizeMaxLength('')).toBeUndefined();
    expect(sanitizeMaxLength(50000)).toBe(50000);
    expect(sanitizeMaxLength(0)).toBeNull();
    expect(sanitizeMaxLength(1_000_001)).toBeNull();
  });

  it('does not treat inventory rows as a live broker or published lag', () => {
    expect(recordedBrokerName('')).toBeNull();
    expect(recordedBrokerName('amqp://user:pass@host/queue')).toBeNull();
    expect(recordedBrokerName('vh.invoice-jobs')).toBe('vh.invoice-jobs');
    expect(inventoryStatus('paused')).toBe('paused');
    expect(inventoryStatusLabel('active', null)).toBe('Inventory recorded');
    expect(inventoryStatusLabel('active', 'vh.invoice-jobs')).toBe('Broker name recorded');
    expect(runtimeStatusLabel()).toBe('Broker not attached');
    expect(BROKER_ABSENT.configured).toBe(false);
    expect(BROKER_ABSENT.detail).toMatch(/throughput are not published/i);
    expect(messagesCopy(false, 0).available).toBe(false);
    expect(messagesCopy(true, 0).title).toBe('No stored messages');
    expect(messagePreview('{"ok":true}')).toBe('{"ok":true}');
  });

  it('reads queue catalog prices from the plan registry', () => {
    const starter = getPlan('queues-starter');
    expect(starter?.category).toBe('queues');
    expect(catalogPlans().map((plan) => plan.id)).toContain('queues-starter');
    expect(catalogPlans()[0]?.monthlyPaise).toBe(starter?.price_monthly_paise);
  });
});
