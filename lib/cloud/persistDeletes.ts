import type { ActionIntent } from '@/lib/action-gateway/types';
import { DomainError } from '@/lib/modules/errors';

type AnySb = {
  from: (table: string) => any; /* PostgREST builder — TODO: generate types */
};

function paramsOf(intent: ActionIntent): Record<string, unknown> {
  return (intent.parameters || {}) as Record<string, unknown>;
}

function actorOwns(intent: ActionIntent, ownerId: string | null | undefined): boolean {
  const owner = String(ownerId || '');
  if (!owner) return false;
  return owner === intent.actor.id || owner === intent.actor.tenantId;
}

async function mayOperate(admin: AnySb, intent: ActionIntent, ownerId: string): Promise<boolean> {
  if (actorOwns(intent, ownerId)) return true;
  const { callerMayOperateCloudOwner } = await import('@/lib/portal/cloudDeskAccess');
  return callerMayOperateCloudOwner(admin, intent.actor.id, ownerId);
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

export async function persistCloudResourceDelete(intent: ActionIntent): Promise<Record<string, unknown>> {
  const params = paramsOf(intent);
  const uri = String(intent.resourceUri || '');

  if (uri.includes('git://')) {
    const repoId = String(params.repo || params.id || uri.split('/').filter(Boolean).pop() || '');
    if (!repoId) throw new DomainError('validation', 'Git delete requires a repository id.', 400);
    try {
      const { gitea } = await import('@/lib/saas/gitea');
      const owned = await gitea.listUserRepos(intent.actor.id);
      const match = (owned || []).find((row) => String(row.id) === String(repoId) || row.name === repoId);
      if (!match) return ack(intent, { persisted: true, alreadyGone: true });
      const owner = String(match.full_name || '').split('/')[0] || intent.actor.id;
      await gitea.deleteRepo(owner, match.name);
      return ack(intent, { persisted: true, resourceId: match.id });
    } catch {
      throw new DomainError('unavailable', 'The git server did not delete that repository.', 503);
    }
  }

  if (uri.includes('n8n://')) {
    const workflowId = String(params.workflowId || params.id || uri.split('/').filter(Boolean).pop() || '');
    if (!workflowId) throw new DomainError('validation', 'Workflow delete requires a workflow id.', 400);
    try {
      const { n8n } = await import('@/lib/saas/n8n');
      const owned = await n8n.listWorkflows(intent.actor.id);
      const match = (owned || []).find((row) => String(row.id) === String(workflowId));
      if (!match) return ack(intent, { persisted: true, alreadyGone: true });
      await n8n.deleteWorkflow(workflowId);
      return ack(intent, { persisted: true, resourceId: workflowId });
    } catch {
      throw new DomainError('unavailable', 'The automation server did not delete that workflow.', 503);
    }
  }

  const knownInventory =
    uri.includes('compute://queues/') ||
    Boolean(params.queueId) ||
    uri.includes('compute://containers/') ||
    (Boolean(params.namespaceId) && !uri.includes('storage://kv/')) ||
    uri.includes('storage://bucket/') ||
    intent.actionVerb === 'delete_bucket' ||
    uri.includes('storage://kv/') ||
    uri.includes('network://cdn/') ||
    uri.includes('network://waf/') ||
    uri.includes('database://') ||
    Boolean(params.databaseId);
  if (!knownInventory) return ack(intent, { persisted: false });

  const { getServiceRoleClient } = await import('@/lib/supabase/service-role');
  const admin = getServiceRoleClient() as unknown as AnySb;

  if (uri.includes('compute://queues/') || params.queueId) {
    const id = String(params.queueId || params.id || uri.split('/').filter(Boolean).pop() || '');
    if (!id) throw new DomainError('validation', 'Queue delete requires a queue id.', 400);
    const { data } = await admin.from('cloud_queues').select('id, user_id').eq('id', id).maybeSingle();
    if (!data) return ack(intent, { persisted: true, alreadyGone: true });
    if (!(await mayOperate(admin, intent, String(data.user_id)))) {
      throw new DomainError('forbidden', 'This queue delete is not on the actor tenant.', 403);
    }
    const { error } = await admin.from('cloud_queues').delete().eq('id', data.id).eq('user_id', data.user_id);
    if (error) throw new DomainError('unavailable', 'The queue record was not deleted.', 503);
    return ack(intent, { persisted: true, resourceId: data.id });
  }

  if (uri.includes('compute://containers/') || (params.namespaceId && !uri.includes('storage://kv/'))) {
    const id = String(params.namespaceId || params.id || uri.split('/').filter(Boolean).pop() || '');
    if (!id) throw new DomainError('validation', 'Namespace delete requires a namespace id.', 400);
    const { data } = await admin.from('cloud_containers').select('id, user_id').eq('id', id).maybeSingle();
    if (!data) return ack(intent, { persisted: true, alreadyGone: true });
    if (!(await mayOperate(admin, intent, String(data.user_id)))) {
      throw new DomainError('forbidden', 'This namespace delete is not on the actor tenant.', 403);
    }
    const { error } = await admin.from('cloud_containers').delete().eq('id', data.id).eq('user_id', data.user_id);
    if (error) throw new DomainError('unavailable', 'The namespace record was not deleted.', 503);
    return ack(intent, { persisted: true, resourceId: data.id });
  }

  if (uri.includes('storage://bucket/') || intent.actionVerb === 'delete_bucket') {
    const name = String(params.name || uri.split('/').filter(Boolean).pop() || '');
    if (!name) throw new DomainError('validation', 'Bucket delete requires a bucket name.', 400);
    const { data } = await admin.from('cloud_storage_buckets').select('id, tenant_id, name').eq('name', name).maybeSingle();
    if (!data) return ack(intent, { persisted: true, alreadyGone: true });
    if (!(await mayOperate(admin, intent, String(data.tenant_id)))) {
      throw new DomainError('forbidden', 'This bucket delete is not on the actor tenant.', 403);
    }
    await admin.from('cloud_storage_objects').delete().eq('bucket_id', data.id).eq('tenant_id', data.tenant_id);
    const { error } = await admin.from('cloud_storage_buckets').delete().eq('id', data.id).eq('tenant_id', data.tenant_id);
    if (error) throw new DomainError('unavailable', 'The bucket record was not deleted.', 503);
    return ack(intent, { persisted: true, resourceId: data.id });
  }

  if (uri.includes('storage://kv/')) {
    const namespaceId = String(params.namespaceId || '');
    const key = params.key == null || params.key === '' ? null : String(params.key);
    if (!namespaceId) throw new DomainError('validation', 'KV delete requires a namespace id.', 400);
    const { data } = await admin.from('cloud_kv_namespaces').select('id, user_id').eq('id', namespaceId).maybeSingle();
    if (!data) return ack(intent, { persisted: true, alreadyGone: true });
    if (!(await mayOperate(admin, intent, String(data.user_id)))) {
      throw new DomainError('forbidden', 'This KV delete is not on the actor tenant.', 403);
    }
    if (key) {
      const { error } = await admin.from('cloud_kv_entries').delete().eq('namespace_id', data.id).eq('key', key);
      if (error) throw new DomainError('unavailable', 'The key was not deleted.', 503);
      return ack(intent, { persisted: true, resourceId: data.id });
    }
    await admin.from('cloud_kv_entries').delete().eq('namespace_id', data.id);
    const { error } = await admin.from('cloud_kv_namespaces').delete().eq('id', data.id).eq('user_id', data.user_id);
    if (error) throw new DomainError('unavailable', 'The namespace was not deleted.', 503);
    return ack(intent, { persisted: true, resourceId: data.id });
  }

  if (uri.includes('network://cdn/')) {
    const id = String(params.id || uri.split('/').filter(Boolean).pop() || '');
    if (!id) throw new DomainError('validation', 'CDN delete requires a policy id.', 400);
    const { data } = await admin.from('edge_cdn_policies').select('id, user_id').eq('id', id).maybeSingle();
    if (!data) return ack(intent, { persisted: true, alreadyGone: true });
    if (!(await mayOperate(admin, intent, String(data.user_id)))) {
      throw new DomainError('forbidden', 'This CDN delete is not on the actor tenant.', 403);
    }
    const { error } = await admin.from('edge_cdn_policies').delete().eq('id', data.id).eq('user_id', data.user_id);
    if (error) throw new DomainError('unavailable', 'The CDN policy was not deleted.', 503);
    return ack(intent, { persisted: true, resourceId: data.id });
  }

  if (uri.includes('network://waf/')) {
    const id = String(params.id || uri.split('/').filter(Boolean).pop() || '');
    if (!id) throw new DomainError('validation', 'WAF delete requires a policy id.', 400);
    const { data } = await admin.from('edge_waf_policies').select('id, user_id').eq('id', id).maybeSingle();
    if (!data) return ack(intent, { persisted: true, alreadyGone: true });
    if (!(await mayOperate(admin, intent, String(data.user_id)))) {
      throw new DomainError('forbidden', 'This WAF delete is not on the actor tenant.', 403);
    }
    const { error } = await admin.from('edge_waf_policies').delete().eq('id', data.id).eq('user_id', data.user_id);
    if (error) throw new DomainError('unavailable', 'The WAF policy was not deleted.', 503);
    return ack(intent, { persisted: true, resourceId: data.id });
  }

  if (uri.includes('database://') || params.databaseId) {
    const id = String(params.databaseId || params.id || uri.split('/').filter(Boolean).pop() || '');
    if (!id) throw new DomainError('validation', 'Database delete requires a database id.', 400);
    const { data } = await admin.from('cloud_databases').select('id, user_id').eq('id', id).maybeSingle();
    if (!data) return ack(intent, { persisted: true, alreadyGone: true });
    if (!(await mayOperate(admin, intent, String(data.user_id)))) {
      throw new DomainError('forbidden', 'This database delete is not on the actor tenant.', 403);
    }
    const { error } = await admin.from('cloud_databases').delete().eq('id', data.id).eq('user_id', data.user_id);
    if (error) throw new DomainError('unavailable', 'The database record was not deleted.', 503);
    return ack(intent, { persisted: true, resourceId: data.id });
  }

  return ack(intent, { persisted: false });
}
