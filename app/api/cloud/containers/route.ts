export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent, type GatewayExecutionOptions } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';

export interface ContainerDeployment {
  id: string;
  name: string;
  image: string;
  replicas: number;
  availableReplicas: number;
  port: number;
  domain?: string;
  cpu: string;
  memory: string;
  status: 'running' | 'scaling' | 'degraded';
}

export interface ContainerNamespace {
  id: string;
  name: string;
  displayName: string;
  namespace: string;
  plan: string;
  status: string;
  cluster: null;
  region: null;
  deployments: ContainerDeployment[];
  cpuUsed: null;
  cpuLimit: string | null;
  memUsed: null;
  memLimit: string | null;
  pods: null;
  createdAt: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string) {
  return UUID_RE.test(value);
}

function planId(raw: unknown) {
  const value = String(raw || 'starter').toLowerCase();
  if (value === 'enterprise') return 'enterprise';
  if (value === 'pro') return 'pro';
  return 'starter';
}

function mapNamespace(row: Record<string, unknown>): ContainerNamespace {
  return {
    id: String(row.id),
    name: String(row.name || row.namespace || ''),
    displayName: String(row.display_name || row.name || row.namespace || ''),
    namespace: String(row.namespace || row.name || ''),
    plan: String(row.plan || 'starter'),
    status: String(row.status || 'provisioning'),
    cluster: null,
    region: null,
    deployments: [],
    cpuUsed: null,
    cpuLimit: row.cpu_limit ? String(row.cpu_limit) : null,
    memUsed: null,
    memLimit: row.memory_limit ? String(row.memory_limit) : null,
    pods: null,
    createdAt: String(row.created_at || ''),
  };
}

async function sessionUser() {
  const supabase = createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function GET() {
  try {
    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to read container namespaces.', { status: 401 });
    const { data, error } = await supabase
      .from('cloud_containers')
      .select('id, name, namespace, display_name, plan, status, cpu_limit, memory_limit, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Namespaces could not be read.', { status: 503 });
    const namespaces = (data || []).map((row) => mapNamespace(row as Record<string, unknown>));
    return ok({
      namespaces,
      stats: {
        totalNamespaces: namespaces.length,
        activeNamespaces: namespaces.filter((item) => item.status === 'active').length,
        cluster: 'not_configured',
      },
      user: { id: user.id, email: user.email },
    });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action = 'create_namespace', name, namespace, displayName, plan, options = {}, intent } = body;
    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to change a namespace.', { status: 401 });

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, intent?.actionVerb || action, {
      category: 'containers',
    });
    if (blocked) return blocked;
    if (intent) return ok(await processActionIntent(intent as ActionIntent, options));

    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;
    if (action === 'delete') {
      const targetId = String(body.namespaceId || body.id || name || namespace || '');
      if (!targetId) return err('BAD_REQUEST', 'Namespace ID is required for deletion.', { status: 400 });
      return deleteNamespace(supabase, user.id, tenantId, targetId, options);
    }

    const label = String(displayName || name || namespace || '').trim();
    if (!label) return err('BAD_REQUEST', 'Namespace name is required.', { status: 400 });
    const slug = label.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || `ns-${Date.now().toString().slice(-4)}`;
    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: { id: user.id, type: 'user', tenantId, roles: ['tenant_admin'] },
      targetService: 'compute',
      actionVerb: 'create_container_namespace',
      resourceUri: `compute://containers/namespaces/${slug}`,
      parameters: { name: slug, displayName: label, plan: planId(plan) },
      idempotencyKey: `ns_create_${Date.now()}_${slug}`,
      createdAt: new Date().toISOString(),
    };
    const gatewayResult = await processActionIntent(actionIntent, {
      ...options,
      tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 2 as const }],
    });
    if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

    const { data: inserted, error: insertError } = await supabase
      .from('cloud_containers')
      .insert({
        user_id: user.id,
        tenant_id: tenantId,
        namespace: slug,
        name: slug,
        display_name: label,
        plan: planId(plan),
        status: 'provisioning',
      })
      .select('id, name, namespace, display_name, plan, status, cpu_limit, memory_limit, created_at')
      .single();
    if (insertError || !inserted) {
      return err('PERSIST_FAILED', insertError?.code === '23505' ? 'That name is already recorded.' : 'The namespace was not saved. No cluster was started.', { status: 503 });
    }
    return ok({
      status: 'executed',
      namespace: mapNamespace(inserted as Record<string, unknown>),
      message: 'The namespace name was recorded. No cluster is attached.',
      gateway: gatewayResult,
    });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function PUT() {
  return err('NOT_CONFIGURED', 'No cluster is attached. The namespace was not scaled.', { status: 503 });
}

async function deleteNamespace(
  supabase: ReturnType<typeof createServerClient>,
  userId: string,
  tenantId: string,
  targetId: string,
  options: GatewayExecutionOptions,
) {
  const actionIntent: ActionIntent = {
    intentId: crypto.randomUUID(),
    actor: { id: userId, type: 'user', tenantId, roles: ['tenant_admin'] },
    targetService: 'compute',
    actionVerb: 'delete',
    resourceUri: `compute://containers/namespaces/${targetId}`,
    parameters: { namespace: targetId },
    idempotencyKey: `ns_del_${Date.now()}_${targetId}`,
    createdAt: new Date().toISOString(),
  };
  const gatewayResult = await processActionIntent(actionIntent, {
    ...options,
    tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 2 }],
  });
  if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

  let matchId = isUuid(targetId) ? targetId : '';
  if (!matchId) {
    if (!/^[a-z0-9-]+$/.test(targetId)) {
      return err('BAD_REQUEST', 'Namespace ID is not valid.', { status: 400 });
    }
    const { data: named, error: lookupError } = await supabase
      .from('cloud_containers')
      .select('id')
      .eq('user_id', userId)
      .or(`namespace.eq.${targetId},name.eq.${targetId}`)
      .limit(1);
    if (lookupError) return err('PERSIST_FAILED', 'The namespace could not be read.', { status: 503 });
    matchId = named?.[0]?.id || '';
  }
  if (!matchId) return err('NOT_FOUND', 'Namespace not found.', { status: 404 });
  const { data, error } = await supabase
    .from('cloud_containers')
    .delete()
    .eq('user_id', userId)
    .eq('id', matchId)
    .select('id');
  if (error) return err('PERSIST_FAILED', 'The namespace was not deleted.', { status: 503 });
  if (!data || data.length === 0) return err('NOT_FOUND', 'Namespace not found.', { status: 404 });
  return ok({ message: 'Namespace record deleted. No cluster was attached.', gateway: gatewayResult });
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = String(searchParams.get('id') || searchParams.get('namespace') || body.id || body.namespace || '');
    if (!id) return err('BAD_REQUEST', 'Namespace ID or name is required.', { status: 400 });
    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete a namespace.', { status: 401 });
    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;
    return deleteNamespace(supabase, user.id, tenantId, id, body.options || {});
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}
