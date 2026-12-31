import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyLeafApproval, readGatewayResult } from '@/components/portal/leaves/leafGatewayApproval';
import { dispatchRegisteredHandler } from '@/lib/modules/intelligence/handlerRegistry';
import type { ActionExecutionResult, ActionIntent } from '@/lib/action-gateway/types';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

function result(partial: Partial<ActionExecutionResult> & Pick<ActionExecutionResult, 'status'>): ActionExecutionResult {
  return {
    intentId: '11111111-1111-4111-8111-111111111111',
    riskTier: 1,
    auditLogId: '',
    timestamp: '2026-12-31T00:00:00.000Z',
    message: 'held',
    ...partial,
  };
}

describe('Pages and Workers leaf approval', () => {
  it('reads 202 envelopes and classifies pending, denied, and expired holds', () => {
    const pending = readGatewayResult({
      success: true,
      data: result({
        status: 'require_confirmation',
        diffPreview: {
          resourceUri: 'compute://pages/projects/docs',
          beforeState: null,
          afterState: { name: 'docs' },
          deltaSummary: 'create docs',
          confirmationToken: 'conf_test',
          expiresAt: '2026-12-31T01:00:00.000Z',
        },
      }),
    });
    expect(classifyLeafApproval(pending)).toBe('pending');

    const denied = readGatewayResult({
      data: result({ status: 'rejected', message: 'Step-up authentication failed or token expired.' }),
    });
    expect(classifyLeafApproval(denied)).toBe('expired');

    const staffDenied = readGatewayResult({
      data: result({ status: 'rejected', riskTier: 3, message: 'Staff rejected the delete.' }),
    });
    expect(classifyLeafApproval(staffDenied)).toBe('denied');

    expect(readGatewayResult({ data: { status: 'executed', intentId: 'x' } })).toBeNull();
  });

  it('keeps confirmation in-place on Pages and Workers leaves', () => {
    const confirm = read('components/portal/leaves/LeafGatewayConfirm.tsx');
    const pages = read('components/portal/leaves/PagesLeaves.tsx');
    const workers = read('components/portal/leaves/WorkersLeaves.tsx');
    const registry = read('lib/modules/intelligence/handlerRegistry.ts');

    expect(confirm).toMatch(/data-approval-state/);
    expect(confirm).toMatch(/No approval pending/);
    expect(confirm).toMatch(/staff_pending/);
    expect(confirm).toMatch(/expired/);
    expect(confirm).toMatch(/denied/);
    expect(confirm).toMatch(/Confirm and save/);
    expect(confirm).toMatch(/Verify and save/);
    expect(confirm).toMatch(/scope=history/);
    expect(confirm).not.toMatch(/Open the .* overview to approve/);

    expect(pages).toMatch(/useLeafGatewayConfirm/);
    expect(pages).toMatch(/gateway\.capture/);
    expect(pages).toMatch(/withGatewayOptions/);
    expect(pages).toMatch(/Create project/);
    expect(pages).toMatch(/Request deploy/);
    expect(pages).toMatch(/Publish files/);
    expect(pages).toMatch(/Delete/);
    expect(pages).toMatch(/result\.status === 202/);
    expect(pages).toMatch(/if \(tokens\) throw new Error/);
    expect(pages).not.toMatch(/Open the Pages overview to approve/);

    expect(workers).toMatch(/useLeafGatewayConfirm/);
    expect(workers).toMatch(/gateway\.capture/);
    expect(workers).toMatch(/create_worker/);
    expect(workers).toMatch(/delete_worker|DELETE/);
    expect(workers).toMatch(/result\.status === 202/);
    expect(workers).toMatch(/if \(tokens\) throw new Error/);
    expect(workers).not.toMatch(/Open the Workers overview to approve/);

    expect(registry).toMatch(/persistComputeDelete/);
    expect(registry).toMatch(/registerIntentHandler\('compute', 'delete', persistComputeDelete\)/);
    expect(registry).toMatch(/registerIntentHandler\('compute', 'delete_worker', persistComputeDelete\)/);
    expect(registry).toMatch(/handler_unregistered/);
  });

  it('fails closed on unregistered compute verbs', async () => {
    const intent: ActionIntent = {
      intentId: '00000000-0000-4000-8000-000000000099',
      actor: { id: 'u1', type: 'user', tenantId: 'u1', roles: ['tenant_developer'] },
      targetService: 'compute',
      actionVerb: 'pages.wipe.unregistered',
      resourceUri: 'compute://pages/projects/docs',
      parameters: {},
      idempotencyKey: 'idem-unregistered-01',
      createdAt: new Date().toISOString(),
    };
    await expect(dispatchRegisteredHandler(intent)).rejects.toMatchObject({ code: 'handler_unregistered' });
  });
});
