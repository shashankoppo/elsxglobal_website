import type { ActionIntent } from '@/lib/action-gateway/types';
import { DomainError } from '@/lib/modules/errors';

function paramsOf(intent: ActionIntent): Record<string, unknown> {
  return (intent.parameters || {}) as Record<string, unknown>;
}

function ack(intent: ActionIntent, extra: Record<string, unknown>) {
  return {
    success: true,
    action: `${intent.targetService}.${intent.actionVerb}`,
    resourceUri: intent.resourceUri,
    executeInRoute: true,
    ...extra,
  };
}

function canPersistLiveSaas(): boolean {
  if (process.env.VITEST && process.env.TEST_DB_GUARD !== '1') return false;
  return true;
}

export function isGitAutomationPersistIntent(intent: ActionIntent): boolean {
  const uri = String(intent.resourceUri || '');
  const verb = String(intent.actionVerb || '');
  if (uri.includes('git://') && (verb === 'create_repository' || verb === 'create_organization')) return true;
  if (uri.includes('n8n://') && (verb === 'create_workflow' || verb === 'activate' || verb === 'deactivate')) return true;
  return false;
}

export async function persistGitAutomation(intent: ActionIntent): Promise<Record<string, unknown>> {
  if (!isGitAutomationPersistIntent(intent)) {
    return ack(intent, { persisted: false });
  }
  if (!canPersistLiveSaas()) {
    return ack(intent, { persisted: false, note: 'Desk route persists the mutation after gateway approval' });
  }

  const params = paramsOf(intent);
  const uri = String(intent.resourceUri || '');
  const actorId = intent.actor.id;

  if (intent.actionVerb === 'create_repository') {
    const name = String(params.name || uri.split('/').filter(Boolean).pop() || '').trim();
    if (!name) throw new DomainError('validation', 'Repository create requires a name.', 400);
    try {
      const { gitea } = await import('@/lib/saas/gitea');
      const repo = await gitea.createRepo(actorId, name, params.private !== false, String(params.description || ''));
      return ack(intent, { persisted: true, repo, resourceId: repo.id });
    } catch {
      throw new DomainError('unavailable', 'The git server did not create that repository.', 503);
    }
  }

  if (intent.actionVerb === 'create_organization') {
    const orgName = String(params.orgName || params.name || uri.split('/').filter(Boolean).pop() || '').trim();
    if (!orgName) throw new DomainError('validation', 'Organization create requires a name.', 400);
    try {
      const { gitea } = await import('@/lib/saas/gitea');
      const org = await gitea.createOrg(actorId, orgName);
      return ack(intent, { persisted: true, org, resourceId: org.id });
    } catch {
      throw new DomainError('unavailable', 'The git server did not create that organization.', 503);
    }
  }

  if (intent.actionVerb === 'create_workflow') {
    const name = String(params.name || '').trim();
    if (!name) throw new DomainError('validation', 'Workflow create requires a name.', 400);
    try {
      const { n8n } = await import('@/lib/saas/n8n');
      const workflow = await n8n.createWorkflow(name, [], {}, actorId);
      return ack(intent, { persisted: true, workflow, resourceId: workflow.id });
    } catch {
      throw new DomainError('unavailable', 'The automation server did not create that workflow.', 503);
    }
  }

  const workflowId = String(params.id || params.workflowId || uri.split('/').filter(Boolean).pop() || '').trim();
  if (!workflowId) throw new DomainError('validation', 'Workflow change requires a workflow id.', 400);
  try {
    const { n8n } = await import('@/lib/saas/n8n');
    const owned = await n8n.listWorkflows(actorId);
    const match = (owned || []).find((row) => String(row.id) === workflowId);
    if (!match) throw new DomainError('not_found', 'That workflow is not on this account.', 404);
    if (intent.actionVerb === 'activate') {
      await n8n.activateWorkflow(workflowId);
      return ack(intent, { persisted: true, workflowId, active: true });
    }
    await n8n.deactivateWorkflow(workflowId);
    return ack(intent, { persisted: true, workflowId, active: false });
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError('unavailable', 'The automation server did not change that workflow.', 503);
  }
}
