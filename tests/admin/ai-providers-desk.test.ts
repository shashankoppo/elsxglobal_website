import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import type { LiteLLMProbeResult } from '@/lib/ai/litellmConfig';
import {
  AI_PROVIDER_STAFF_SELECT,
  aiProvidersInventoryEmptyCopy,
  mapAdminAiProvider,
  maskProviderKey,
  providerMatchesQuery,
  staffAiProvidersBackendCopy,
  staffPayloadLeaksSecret,
  staffSafeAiProviderRow,
  stripAiProviderSecrets,
  summarizeAiProviders,
} from '@/lib/admin/aiProvidersDesk';

const ROOT = process.cwd();
const FULL_SECRET = 'sk-live-THISISAFULLPROVIDERSECRET99';

function probe(partial: Partial<LiteLLMProbeResult>): LiteLLMProbeResult {
  return {
    ok: false,
    configured: false,
    reachable: false,
    authenticated: false,
    statusCode: 0,
    latencyMs: 9,
    message: 'internal probe text must not leak http://litellm-container:4000',
    ...partial,
  };
}

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin AI providers desk', () => {
  it('maps stored inventory with masked keys and no GPU or cache claims', () => {
    const provider = mapAdminAiProvider(
      {
        id: '11111111-1111-4111-8111-111111111111',
        tenant_id: '22222222-2222-4222-8222-222222222222',
        provider_id: 'tenant:chat',
        provider_name: 'Tenant chat route',
        default_model: 'chat-small',
        status: 'operational',
        api_key_masked: FULL_SECRET,
        api_key: FULL_SECRET,
        master_key: 'sk-master-SHOULDNEVERAPPEAR',
        created_at: '2026-12-01T00:00:00.000Z',
      },
      probe({ configured: false }),
      'owner@example.com',
    );
    expect(provider.ownerEmail).toBe('owner@example.com');
    expect(provider.providerLabel).toBe('Tenant chat route');
    expect(provider.keyMasked).toBe('sk-…ET99');
    expect(provider.modelCount).toBeNull();
    expect(provider.runtimeStatus).toBe('unconfigured');
    expect(JSON.stringify(provider)).not.toMatch(
      /THISISAFULLPROVIDERSECRET99|SHOULDNEVERAPPEAR|gpu fleet|cache savings|ai\.elsxglobal\.com/i,
    );
    expect(provider).not.toHaveProperty('api_key');
    expect(provider).not.toHaveProperty('api_key_masked');
    expect(provider).not.toHaveProperty('master_key');
  });

  it('masks full secrets to prefix and last4 and keeps stored masks', () => {
    expect(maskProviderKey(FULL_SECRET)).toBe('sk-…ET99');
    expect(maskProviderKey('sk-••••platform')).toBe('sk-••••platform');
    expect(maskProviderKey('')).toBe('Not stored');
    expect(maskProviderKey('short')).toBe('short');
    expect(staffPayloadLeaksSecret({ keyMasked: 'sk-…ET99' })).toBe(false);
    expect(staffPayloadLeaksSecret({ api_key: FULL_SECRET })).toBe(true);
  });

  it('searches across owner email, tenant, provider label, and model', () => {
    const provider = mapAdminAiProvider(
      {
        id: 'abcd',
        tenant_id: 'tenant-9',
        provider_name: 'checkout-llm',
        default_model: 'route-a',
        status: 'maintenance',
        api_key_masked: 'sk-••••plat',
      },
      probe({ configured: true, reachable: true, authenticated: true, ok: true, modelsSample: ['route-a'] }),
      '',
    );
    expect(provider.tenantScoped).toBe(true);
    expect(provider.ownerEmail).toBe('');
    expect(providerMatchesQuery(provider, 'tenant-9')).toBe(true);
    expect(providerMatchesQuery(provider, 'checkout-llm')).toBe(true);
    expect(providerMatchesQuery(provider, 'route-a')).toBe(true);
    expect(providerMatchesQuery(provider, 'missing')).toBe(false);

    const owned = mapAdminAiProvider(
      {
        id: 'efgh',
        tenant_id: '22222222-2222-4222-8222-222222222222',
        provider_name: 'checkout-llm',
        default_model: 'route-a',
        status: 'operational',
      },
      probe({ configured: false }),
      'buyer@example.com',
    );
    expect(owned.ownerEmail).toBe('buyer@example.com');
    expect(providerMatchesQuery(owned, 'buyer@')).toBe(true);
  });

  it('strips secret columns and omits them from the staff select', () => {
    const cleaned = stripAiProviderSecrets({
      provider_name: 'platform-row',
      api_key: FULL_SECRET,
      api_key_masked: FULL_SECRET,
      master_key: 'sk-master-SHOULDNEVERAPPEAR',
      tenant_id: 'platform',
    });
    expect(cleaned.provider_name).toBe('platform-row');
    expect(cleaned.tenant_id).toBe('platform');
    expect(cleaned).not.toHaveProperty('api_key');
    expect(cleaned).not.toHaveProperty('master_key');
    expect(cleaned.api_key_masked).toBe('sk-…ET99');
    expect(AI_PROVIDER_STAFF_SELECT).not.toMatch(/(?:^|, )api_key(?!_masked)|master_key|secret/i);
    expect(AI_PROVIDER_STAFF_SELECT).toMatch(/api_key_masked|provider_name|default_model/);
    expect(JSON.stringify(staffSafeAiProviderRow({ api_key: FULL_SECRET, api_key_masked: FULL_SECRET }))).not.toMatch(
      /THISISAFULLPROVIDERSECRET99/,
    );
  });

  it('keeps empty inventory distinct from a failed load', () => {
    expect(aiProvidersInventoryEmptyCopy(false)).toMatchObject({
      title: 'No AI providers',
    });
    expect(aiProvidersInventoryEmptyCopy(false).hint).toMatch(/nothing is simulated/);
    expect(aiProvidersInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(aiProvidersInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizeAiProviders([])).toMatchObject({ providers: 0, operational: 0, paused: 0 });
  });

  it('reports LiteLLM probe honesty without inventing a GPU fleet or cache savings', () => {
    const absent = staffAiProvidersBackendCopy(probe({ configured: false }));
    expect(absent.status).toBe('unconfigured');
    expect(absent.gpu).toBe(false);
    expect(absent.cacheSavings).toBe(false);
    expect(absent.detail).toMatch(/does not invent a GPU fleet, cache savings, or a public AI hostname/);
    expect(absent.detail).not.toMatch(/litellm-container|ai\.elsxglobal\.com/i);

    const unreachable = staffAiProvidersBackendCopy(probe({ configured: true, reachable: false }));
    expect(unreachable.status).toBe('unreachable');

    const rejected = staffAiProvidersBackendCopy(
      probe({ configured: true, reachable: true, authenticated: false, ok: false }),
    );
    expect(rejected.status).toBe('rejected');

    const live = staffAiProvidersBackendCopy(
      probe({
        configured: true,
        reachable: true,
        authenticated: true,
        ok: true,
        modelsSample: ['route-a'],
      }),
    );
    expect(live.status).toBe('operational');
    expect(live.fleet).toBe(false);
  });

  it('keeps the staff desk session-gated and inventory-only', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/ai-governance/page.tsx');
    const desk = read('app/admin/components/ai-providers-desk.tsx');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-ai-providers-inventory/);
    expect(adminRoute).toMatch(/AI_PROVIDERS_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/AI provider inventory could not be loaded/);
    expect(adminRoute).toMatch(/AI_PROVIDER_STAFF_SELECT/);
    expect(adminRoute).toMatch(/probeLiteLLM/);
    expect(adminPage).toMatch(/AiProvidersDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(adminPage).toMatch(/Agent autonomy/);
    expect(desk).toMatch(/list-ai-providers-inventory/);
    expect(desk).toMatch(/aiProvidersInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).not.toMatch(/Play\/Pause|Raw row JSON|GPU fleet size|cache hit rate|ai\.elsxglobal\.com/i);
    expect(canPerformAdminAction('ops_admin', 'list-ai-providers-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-ai-providers-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-ai-providers-inventory')).toBe(false);
  });
});
