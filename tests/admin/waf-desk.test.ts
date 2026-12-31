import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  WAF_STAFF_SELECT,
  mapAdminWafPolicy,
  policyMatchesQuery,
  staffSafeWafRow,
  staffWafBackendCopy,
  stripWafSecrets,
  summarizePolicies,
  wafInventoryEmptyCopy,
} from '@/lib/admin/wafDesk';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin waf desk', () => {
  it('maps stored inventory without metadata, dummy hits, or a live WAF fleet', () => {
    const policy = mapAdminWafPolicy(
      {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222',
        org_id: '33333333-3333-4333-8333-333333333333',
        name: 'marketing-waf',
        mode: 'block',
        ruleset: 'owasp_core',
        target_domain: 'app.example.com',
        status: 'draft',
        provider: 'manual',
        external_id: null,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-02T00:00:00.000Z',
        metadata: { api_key: 'waf-secret', hits: 1204, blocked: 88 },
      },
      'owner@example.com',
    );
    expect(policy.ownerEmail).toBe('owner@example.com');
    expect(policy.name).toBe('marketing-waf');
    expect(policy.targetDomain).toBe('app.example.com');
    expect(policy.modeLabel).toBe('Block intent');
    expect(policy.rulesetLabel).toBe('OWASP Core ruleset metadata');
    expect(policy.inventoryStatusLabel).toBe('Stored, not inspecting');
    expect(policy.adapterStatusLabel).toBe('In-process inspect on this deployment');
    expect(policy.hits).toBeNull();
    expect(policy.blocked).toBeNull();
    expect(policy.rules[0]?.hits).toBeNull();
    expect(policy.rules[0]?.blocked).toBeNull();
    expect(JSON.stringify(policy)).not.toMatch(/waf-secret|api_key|"metadata"|1204/i);
    expect(policy).not.toHaveProperty('metadata');
  });

  it('searches across owner email, tenant, policy name, and stored domain', () => {
    const policy = mapAdminWafPolicy(
      {
        id: 'abcd',
        name: 'checkout-waf',
        user_id: 'tenant-9',
        target_domain: 'shop.example.com',
        mode: 'detect',
        ruleset: 'owasp_core',
        status: 'disabled',
      },
      'buyer@example.com',
    );
    expect(policyMatchesQuery(policy, 'buyer@')).toBe(true);
    expect(policyMatchesQuery(policy, 'tenant-9')).toBe(true);
    expect(policyMatchesQuery(policy, 'checkout-waf')).toBe(true);
    expect(policyMatchesQuery(policy, 'shop.example.com')).toBe(true);
    expect(policyMatchesQuery(policy, 'owasp_core')).toBe(true);
    expect(policyMatchesQuery(policy, 'waf-secret')).toBe(false);
    expect(policyMatchesQuery(policy, 'missing')).toBe(false);
  });

  it('strips secrets and keeps metadata and hits off the staff select', () => {
    const cleaned = stripWafSecrets({
      name: 'marketing-waf',
      metadata: { token: 'tok' },
      api_key: 'tok',
      hits: 9,
      user_id: 'u1',
    });
    expect(cleaned).toEqual({ name: 'marketing-waf', user_id: 'u1' });
    expect(WAF_STAFF_SELECT).toMatch(/mode|ruleset|target_domain/);
    expect(WAF_STAFF_SELECT).not.toMatch(/metadata|password|secret|token|hash|api_key|hits/i);
    expect(staffSafeWafRow({ name: 'marketing-waf', metadata: { hits: 1 }, api_key: 'tok', hits_count: 4 })).toEqual({
      name: 'marketing-waf',
    });
  });

  it('keeps empty inventory distinct from a failed load and does not invent dummy policies', () => {
    expect(wafInventoryEmptyCopy(false)).toMatchObject({
      title: 'No WAF policies',
      hint: 'Empty is correct — nothing is simulated.',
    });
    expect(wafInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(wafInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizePolicies([])).toMatchObject({
      policies: 0,
      draft: 0,
      disabled: 0,
      hits: null,
      blocked: null,
    });
  });

  it('reports adapter honesty without a live WAF fleet, hits, or blocked-attack counts', () => {
    const copy = staffWafBackendCopy();
    expect(copy.fleet).toBe(false);
    expect(copy.hits).toBe(false);
    expect(copy.blocked).toBe(false);
    expect(copy.detail).toMatch(/inspect public \/c\/ and \/w\/ requests/);
    expect(copy.detail).toMatch(/not a managed WAF fleet/);
    expect(copy.meters.hits).toBeNull();
    expect(copy.meters.blocked).toBeNull();
    expect(copy.honesty).toMatch(/Live rule hits, blocked-attack counts, and a managed WAF fleet are not published/);
  });

  it('keeps the staff desk session-gated and inventory-only', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/waf/page.tsx');
    const desk = read('app/admin/components/waf-desk.tsx');
    const customerWaf = read('app/api/cloud/waf/route.ts');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-waf-inventory/);
    expect(adminRoute).toMatch(/WAF_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/WAF inventory could not be loaded/);
    expect(adminRoute).toMatch(/WAF_STAFF_SELECT/);
    expect(adminPage).toMatch(/WafDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(desk).toMatch(/list-waf-inventory/);
    expect(desk).toMatch(/wafInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).toMatch(/Rule hits/);
    expect(desk).toMatch(/Unpublished/);
    expect(desk).not.toMatch(/Play\/Pause|Raw row JSON|attack graph|blocked-attack fleet|hits_count/i);
    expect(customerWaf).toMatch(/WAF_ADAPTER_NOT_CONFIGURED/);
    expect(canPerformAdminAction('ops_admin', 'list-waf-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-waf-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-waf-inventory')).toBe(false);
  });
});
