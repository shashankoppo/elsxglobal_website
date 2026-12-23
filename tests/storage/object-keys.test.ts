import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  normalizeStorageRegion,
  sanitizeBucketName,
  sanitizeObjectKey,
} from '@/lib/storage/objectKeys';

describe('object storage keys', () => {
  it('maps legacy region labels onto inventory region ids', () => {
    expect(normalizeStorageRegion('ap-south-1')).toBe('ap_south_mumbai');
    expect(normalizeStorageRegion('Mumbai, India (ap-south)')).toBe('ap_south_mumbai');
    expect(normalizeStorageRegion('Western Europe (Frankfurt)')).toBe('eu_west_frankfurt');
    expect(normalizeStorageRegion('auto_anycast')).toBe('auto_anycast');
  });

  it('accepts safe bucket names and object keys', () => {
    expect(sanitizeBucketName('App Assets')).toBe('app-assets');
    expect(sanitizeBucketName('ab')).toBeNull();
    expect(sanitizeObjectKey('invoices/2026/q1.pdf')).toBe('invoices/2026/q1.pdf');
    expect(sanitizeObjectKey('../secret')).toBeNull();
  });

  it('formats stored bytes without inventing usage', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1536)).toBe('1.50 KB');
  });
});
