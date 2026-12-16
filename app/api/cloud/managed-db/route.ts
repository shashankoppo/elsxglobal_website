export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import { managedSupabase, ManagedProject } from '@/lib/saas/managed-supabase';

function planId(raw: unknown): 'starter' | 'pro' | 'enterprise' {
  const value = String(raw || 'starter').toLowerCase();
  if (value === 'enterprise') return 'enterprise';
  if (value === 'pro' || value === 'team') return 'pro';
  return 'starter';
}

function providerPlan(raw: unknown): ManagedProject['plan'] {
  const value = String(raw || 'pro').toLowerCase();
  if (value === 'enterprise') return 'enterprise';
  if (value === 'team') return 'team';
  if (value === 'free' || value === 'starter') return 'free';
  return 'pro';
}

function mapStatus(status: string): ManagedProject['status'] {
  if (status === 'active') return 'active_healthy';
  if (status === 'stopped') return 'paused';
  if (status === 'deleted') return 'removed';
  return 'coming_up';
}

function mapRow(row: Record<string, unknown>, userId: string): ManagedProject & { externalRef: string | null; metrics: 'not_published' } {
  return {
    id: String(row.id),
    userId,
    name: String(row.name || ''),
    region: String(row.region || ''),
    status: mapStatus(String(row.status || 'provisioning')),
    dbHost: row.host ? String(row.host) : '',
    dbPort: Number(row.port) || 5432,
    dbName: row.database_name ? String(row.database_name) : '',
    apiUrl: row.api_url ? String(row.api_url) : '',
    anonKey: '',
    plan: providerPlan(row.plan),
    createdAt: String(row.created_at || ''),
    externalRef: row.external_ref ? String(row.external_ref) : null,
    metrics: 'not_published',
  };
}

export async function GET() {
  try {
    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to read databases.', { status: 401 });

    const { data, error } = await supabase
      .from('cloud_databases')
      .select('id, name, region, status, host, port, database_name, api_url, plan, external_ref, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Databases could not be read.', { status: 503 });

    const projects = (data || []).map((row) => mapRow(row as Record<string, unknown>, user.id));
    return ok({
      projects,
      stats: {
        total: projects.length,
        active: projects.filter((project) => project.status === 'active_healthy').length,
        regions: Array.from(new Set(projects.map((project) => project.region).filter(Boolean))),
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
    const { name, region = 'ap-south-1', plan = 'pro', dbPassword, options = {}, intent } = body;
    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to create a database.', { status: 401 });

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, intent?.actionVerb || 'create_managed_database', {
      category: 'managed_db',
    });
    if (blocked) return blocked;
    if (intent) return ok(await processActionIntent(intent as ActionIntent, options));
    if (!name) return err('BAD_REQUEST', 'Project name is required.', { status: 400 });

    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;
    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: { id: user.id, type: 'user', tenantId, roles: ['tenant_admin'] },
      targetService: 'database',
      actionVerb: 'create_managed_database',
      resourceUri: `database://projects/${encodeURIComponent(String(name))}`,
      parameters: { name, region, plan: planId(plan) },
      idempotencyKey: `db_create_${Date.now()}_${name}`,
      createdAt: new Date().toISOString(),
    };
    const gatewayResult = await processActionIntent(actionIntent, {
      ...options,
      tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 2 as const }],
    });
    if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

    let createdProject: ManagedProject;
    try {
      createdProject = await managedSupabase.createProject(user.id, String(name), String(region), dbPassword, providerPlan(plan));
    } catch {
      return err('UPSTREAM_UNAVAILABLE', 'The database provider did not create a project.', { status: 503 });
    }

    const { data: inserted, error: insertError } = await supabase
      .from('cloud_databases')
      .insert({
        user_id: user.id,
        tenant_id: tenantId,
        name: createdProject.name,
        engine: 'postgres',
        plan: planId(plan),
        status: createdProject.status === 'active_healthy' ? 'active' : 'provisioning',
        host: createdProject.dbHost || null,
        port: createdProject.dbPort || null,
        database_name: createdProject.dbName || null,
        api_url: createdProject.apiUrl || null,
        external_ref: createdProject.id,
        region: createdProject.region || String(region),
      })
      .select('id, name, region, status, host, port, database_name, api_url, plan, external_ref, created_at')
      .single();
    if (insertError || !inserted) {
      return err('PERSIST_FAILED', 'The provider project was not recorded.', { status: 503 });
    }

    const project = mapRow(inserted as Record<string, unknown>, user.id);
    return ok({
      status: 'executed',
      project: {
        ...project,
        anonKey: createdProject.anonKey || null,
      },
      gateway: gatewayResult,
    });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = String(searchParams.get('id') || searchParams.get('projectRef') || body.id || body.projectRef || '');
    const options = body.options || {};
    if (!id) return err('BAD_REQUEST', 'Project ID is required.', { status: 400 });

    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete a database.', { status: 401 });
    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;

    const { data: existing, error: readError } = await supabase
      .from('cloud_databases')
      .select('id, external_ref')
      .eq('user_id', user.id)
      .eq('id', id)
      .maybeSingle();
    if (readError) return err('PERSIST_FAILED', 'The database could not be read.', { status: 503 });
    if (!existing) return err('NOT_FOUND', 'Database not found.', { status: 404 });

    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: { id: user.id, type: 'user', tenantId, roles: ['tenant_admin'] },
      targetService: 'database',
      actionVerb: 'delete',
      resourceUri: `database://projects/${id}`,
      parameters: { projectId: id },
      idempotencyKey: `db_del_${Date.now()}_${id}`,
      createdAt: new Date().toISOString(),
    };
    const gatewayResult = await processActionIntent(actionIntent, {
      ...options,
      tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 3 as const }],
    });
    if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

    if (existing.external_ref) {
      try {
        await managedSupabase.deleteProject(String(existing.external_ref));
      } catch {
        return err('UPSTREAM_UNAVAILABLE', 'The database provider did not delete the project. The account record was kept.', { status: 503 });
      }
    }

    const { error } = await supabase.from('cloud_databases').delete().eq('id', existing.id).eq('user_id', user.id);
    if (error) return err('PERSIST_FAILED', 'The database record was not deleted.', { status: 503 });
    return ok({ message: 'Database record deleted.', gateway: gatewayResult });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}
