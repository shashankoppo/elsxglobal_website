import { describe, expect, it } from 'vitest';
import {
  fqdnForRecord,
  sanitizeRecordName,
  sanitizeTtl,
  sanitizeZoneDomain,
  validateRecordContent,
} from '@/lib/dns/records';

describe('dns record validation', () => {
  it('accepts zone domains and rejects bare labels', () => {
    expect(sanitizeZoneDomain('Example.COM.')).toBe('example.com');
    expect(sanitizeZoneDomain('localhost')).toBeNull();
    expect(sanitizeZoneDomain('../etc')).toBeNull();
  });

  it('normalizes record names inside a zone', () => {
    expect(sanitizeRecordName('@', 'example.com')).toBe('@');
    expect(sanitizeRecordName('www.example.com', 'example.com')).toBe('www');
    expect(sanitizeRecordName('api', 'example.com')).toBe('api');
    expect(sanitizeRecordName('bad name', 'example.com')).toBeNull();
  });

  it('validates A, CNAME, MX, and TTL without inventing values', () => {
    expect(validateRecordContent('A', '203.0.113.10')).toEqual({ content: '203.0.113.10', priority: null });
    expect(validateRecordContent('A', 'not-an-ip')).toEqual({ error: 'A records need an IPv4 address.' });
    expect(validateRecordContent('CNAME', 'origin.example.com.')).toEqual({
      content: 'origin.example.com',
      priority: null,
    });
    expect(validateRecordContent('MX', 'mail.example.com', 10)).toEqual({
      content: 'mail.example.com',
      priority: 10,
    });
    expect(sanitizeTtl(300)).toBe(300);
    expect(sanitizeTtl(30)).toBeNull();
    expect(fqdnForRecord('@', 'example.com')).toBe('example.com');
    expect(fqdnForRecord('www', 'example.com')).toBe('www.example.com');
  });
});
