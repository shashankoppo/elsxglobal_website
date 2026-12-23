import crypto from 'crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { isTier1AutoExecute } from '@/lib/action-gateway/tier1-auto';
import type { ActionIntent } from '@/lib/action-gateway/types';

vi.mock('@/lib/supabase/service-role', () => ({
  getServiceRoleClient: () => ({
    from: (table: string) => ({
      insert: () => ({
        select: () => ({
          single: async () => ({
            data: { id: 't1', subject: 'Need help', title: 'Need help', status: 'open' },
            error: null,
          }),
        }),
        then: (resolve: (v: { error: null }) => unknown) =>
          Promise.resolve({ error: null }).then(resolve),
      }),
      upsert: async () => ({ error: null }),
    }),
  }),
}));

function intent(partial: Partial<ActionIntent> & Pick<ActionIntent, 'actionVerb'>): ActionIntent {
  return {
    intentId: crypto.randomUUID(),
    actor: {
      id: '11111111-1111-4111-8111-111111111111',
      type: 'user',
      tenantId: '11111111-1111-4111-8111-111111111111',
      roles: ['customer'],
    },
    targetService: 'platform',
    resourceUri: 'vaulthost://tenants/11111111-1111-4111-8111-111111111111/support/ticket',
    parameters: { title: 'Need help', message: 'Portal login failed twice' },
    idempotencyKey: `asst_${crypto.randomUUID()}`,
    createdAt: new Date().toISOString(),
    ...partial,
  };
}

describe('assistant Action Gateway writes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('marks ticket/lead/memory as Tier-1 auto-execute', () => {
    expect(isTier1AutoExecute('platform', 'create_ticket')).toBe(true);
    expect(isTier1AutoExecute('platform', 'create_lead')).toBe(true);
    expect(isTier1AutoExecute('platform', 'upsert_memory')).toBe(true);
    expect(isTier1AutoExecute('dns', 'create_record')).toBe(false);
  });

  it('executes create_ticket without a confirmation token', async () => {
    const result = await processActionIntent(intent({ actionVerb: 'create_ticket' }));
    expect(result.status).toBe('executed');
    expect(result.riskTier).toBe(1);
    expect(result.auditLogId).toBeTruthy();
  });

  it('still requires confirmation for DNS create_record', async () => {
    const result = await processActionIntent(
      intent({
        actionVerb: 'create_record',
        targetService: 'dns',
        resourceUri: 'dns://www.example',
        parameters: { name: 'www' },
      })
    );
    expect(result.status).toBe('require_confirmation');
  });
});
