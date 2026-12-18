import { afterEach, describe, expect, it } from 'vitest';
import {
  CANONICAL_HEALTHY_STATUS,
  hasEligibleNodeForAutoFulfill,
  isCanonicalNodeStatusAutoFulfillEnabled,
  isHealthyNodeStatus,
} from '@/lib/platform/node-status';

const FLAG = 'ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL';
const PREV = process.env[FLAG];

afterEach(() => {
  if (PREV === undefined) delete process.env[FLAG];
  else process.env[FLAG] = PREV;
});

describe('node-status characterization (flag OFF = pre-Wave-0)', () => {
  it('canonical healthy is active (schema + fulfillment SSOT)', () => {
    expect(CANONICAL_HEALTHY_STATUS).toBe('active');
  });

  it('flag OFF: only active counts — active-only / online-only / mixed / empty', () => {
    delete process.env[FLAG];
    expect(isCanonicalNodeStatusAutoFulfillEnabled()).toBe(false);

    expect(hasEligibleNodeForAutoFulfill(['active'])).toBe(true);
    expect(hasEligibleNodeForAutoFulfill(['online'])).toBe(false);
    expect(hasEligibleNodeForAutoFulfill(['online', 'offline'])).toBe(false);
    expect(hasEligibleNodeForAutoFulfill(['active', 'online', 'offline'])).toBe(true);
    expect(hasEligibleNodeForAutoFulfill([])).toBe(false);
    expect(isHealthyNodeStatus('online')).toBe(false);
    expect(isHealthyNodeStatus('active')).toBe(true);
  });
});

describe('node-status canonical aliases (flag ON)', () => {
  it('flag ON: active-only / online-only / mixed / empty', () => {
    process.env[FLAG] = 'true';
    expect(isCanonicalNodeStatusAutoFulfillEnabled()).toBe(true);

    expect(hasEligibleNodeForAutoFulfill(['active'])).toBe(true);
    expect(hasEligibleNodeForAutoFulfill(['online'])).toBe(true);
    expect(hasEligibleNodeForAutoFulfill(['online', 'offline'])).toBe(true);
    expect(hasEligibleNodeForAutoFulfill(['active', 'online', 'offline'])).toBe(true);
    expect(hasEligibleNodeForAutoFulfill([])).toBe(false);
    expect(hasEligibleNodeForAutoFulfill(['offline', 'maintenance'])).toBe(false);
  });

  it('reads flag at call time (env change between calls in one process)', () => {
    delete process.env[FLAG];
    expect(isHealthyNodeStatus('online')).toBe(false);

    process.env[FLAG] = 'true';
    expect(isHealthyNodeStatus('online')).toBe(true);

    process.env[FLAG] = 'TRUE'; // not exact "true"
    expect(isCanonicalNodeStatusAutoFulfillEnabled()).toBe(false);
    expect(isHealthyNodeStatus('online')).toBe(false);

    process.env[FLAG] = '1';
    expect(isCanonicalNodeStatusAutoFulfillEnabled()).toBe(false);
  });
});
