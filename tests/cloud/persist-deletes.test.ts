import { describe, expect, it } from 'vitest';
import { persistCloudResourceDelete } from '@/lib/cloud/persistDeletes';
import type { ActionIntent } from '@/lib/action-gateway/types';

function intent(partial: Partial<ActionIntent> & Pick<ActionIntent, 'resourceUri' | 'actionVerb'>): ActionIntent {
  return {
    intentId: 'intent-test',
    actor: { id: 'user-1', type: 'user', tenantId: 'user-1', roles: ['tenant_admin'] },
    targetService: 'storage',
    parameters: {},
    idempotencyKey: 'idem-test',
    createdAt: new Date().toISOString(),
    ...partial,
  };
}

describe('persistCloudResourceDelete', () => {
  it('reports persisted false for an unknown resource uri', async () => {
    const result = await persistCloudResourceDelete(
      intent({ resourceUri: 'storage://unknown/item', actionVerb: 'delete' }),
    );
    expect(result.persisted).toBe(false);
    expect(result.executeInRoute).toBe(true);
  });
});
