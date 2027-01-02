import { describe, expect, it } from 'vitest';
import { persistGitAutomation } from '@/lib/cloud/persistGitAutomation';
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

describe('persistGitAutomation', () => {
  it('leaves unmatched verbs unpersisted', async () => {
    const result = await persistGitAutomation(
      intent({ resourceUri: 'storage://bucket/demo', actionVerb: 'create_bucket' }),
    );
    expect(result.persisted).toBe(false);
    expect(result.executeInRoute).toBe(true);
  });

  it('does not call the git server during unit tests', async () => {
    const result = await persistGitAutomation(
      intent({
        resourceUri: 'git://gitea/repos/user-1/demo',
        actionVerb: 'create_repository',
        parameters: { name: 'demo' },
      }),
    );
    expect(result.persisted).toBe(false);
  });
});
