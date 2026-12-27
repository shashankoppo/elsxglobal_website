import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { categoryFromGatewayIntent } from '@/lib/billing/entitlement';

const ROOT = path.join(__dirname, '..', '..');

function read(rel: string) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin subscriptions use the live hosting_subscriptions table', () => {
  it('does not query the unused subscriptions control-plane table', () => {
    const source = read('app/api/admin/billing/subscriptions/route.ts');
    expect(source).toMatch(/from\('hosting_subscriptions'\)/);
    expect(source).not.toMatch(/from\('subscriptions'\)/);
    expect(source).toMatch(/getPlan/);
    expect(source).not.toMatch(/vps-enterprise-16g/);
    expect(source).toMatch(/amount_paise/);
  });

  it('maps Action Gateway creates to a paid plan category', () => {
    expect(categoryFromGatewayIntent({ targetService: 'dns', resourceUri: 'dns://zone/example.com' })).toBe('dns');
    expect(categoryFromGatewayIntent({ targetService: 'database', resourceUri: 'database://projects/orders' })).toBe('managed_db');
    expect(categoryFromGatewayIntent({ targetService: 'storage', resourceUri: 'storage://bucket/media' })).toBe('object_storage');
    expect(categoryFromGatewayIntent({ targetService: 'ai_gateway', resourceUri: 'ai://keys/chat' })).toBe('ai_services');
  });
});
