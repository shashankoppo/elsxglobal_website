import { describe, expect, it } from 'vitest';
import {
  currentCorrelationId,
  resolveCorrelationId,
  runWithCorrelationId,
  correlationHeaders,
} from '@/lib/core/correlation';

describe('correlation id', () => {
  it('mints when inbound missing', () => {
    const id = resolveCorrelationId(null);
    expect(id.length).toBeGreaterThanOrEqual(8);
  });

  it('propagates via ALS', () => {
    runWithCorrelationId('corr-abc', () => {
      expect(currentCorrelationId()).toBe('corr-abc');
      expect(correlationHeaders()['x-correlation-id']).toBe('corr-abc');
    });
  });
});
