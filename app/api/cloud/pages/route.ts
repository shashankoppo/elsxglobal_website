export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent, type GatewayExecutionOptions } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';

export interface DeploymentInfo {
  id: string;
  commitHash: string | null;
  commitMessage: string | null;
  status: 'success' | 'building' | 'queued' | 'failed';
  createdAt: string;
}

export interface PagesProject {
  id: string;
  name: string;
  gitRepo: string;
  branch: string;
  framework: string | null;
  buildCommand: string | null;
  outputDir: string | null;
  domain: string | null;
  status: string;
  latestDeployment?: DeploymentInfo | null;
  createdAt: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string) {
  return UUID_RE.test(value);
}

function persistMessage(code?: string) {
  if (code === '23505') return 'That name is already recorded.';
  return 'The record was not saved.';
}

function mapProject(row: Record<string, unknown>): PagesProject {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    gitRepo: String(row.git_repo || ''),
    branch: String(row.branch || 'main'),
    framework: row.framework ? String(row.framework) : null,
    buildCommand: row.build_command ? String(row.build_command) : null,
    outputDir: row.output_dir ? String(row.output_dir) : null,
    domain: row.domain ? String(row.domain) : null,
    status: String(row.status || 'idle'),
    latestDeployment: null,
    createdAt: String(row.created_at || ''),
  };
}

async function sessionUser() {
  const supabase = createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('id') || searchParams.get('projectId');
    const action = searchParams.get('action');
    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to read Pages projects.', { status: 401 });

    if (action === 'logs') {
      if (!projectId) return err('BAD_REQUEST', 'Project ID is required.', { status: 400 });
      let projectQuery = supabase.from('cloud_pages_projects').select('id').eq('user_id', user.id);
      projectQuery = isUuid(projectId) ? projectQuery.eq('id', projectId) : projectQuery.eq('name', projectId);
      const { data: project, error: projectError } = await projectQuery.maybeSingle();
      if (projectError) return err('PERSIST_FAILED', 'Projects could not be read.', { status: 503 });
      if (!project) return err('NOT_FOUND', 'Pages project not found.', { status: 404 });
      const { data: deployments, error: logError } = await supabase
        .from('cloud_deployments')
        .select('logs, status, created_at')
        .eq('project_id', project.id)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1);
      if (logError) return err('PERSIST_FAILED', 'Build logs could not be read.', { status: 503 });
      const stored = deployments?.[0]?.logs ? String(deployments[0].logs) : '';
      const logs = stored
        ? stored.split('\n').filter(Boolean)
        : ['No build log is published. A builder is not attached to this project.'];
      return ok({ projectId: project.id, logs, builder: 'not_attached' });
    }

    const { data: rows, error } = await supabase
      .from('cloud_pages_projects')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Projects could not be read.', { status: 503 });
    const projects = (rows || []).map((row) => mapProject(row as Record<string, unknown>));

    if (projectId) {
      const project = projects.find((item) => item.id === projectId || item.name === projectId);
      if (!project) return err('NOT_FOUND', 'Pages project not found.', { status: 404 });
      return ok({ project, user: { id: user.id, email: user.email } });
    }

    return ok({
      projects,
      stats: {
        totalProjects: projects.length,
        activeDeployments: projects.filter((item) => item.status === 'live').length,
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
    const {
      action = 'create',
      name,
      gitRepo,
      repoUrl,
      branch = 'main',
      buildCommand = 'npm run build',
      outputDir = '.next',
      domain,
      options = {},
      intent,
    } = body;
    const finalGitRepo = gitRepo || repoUrl;
    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to change a Pages project.', { status: 401 });

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, intent?.actionVerb || action, {
      category: 'pages',
    });
    if (blocked) return blocked;

    if (intent) {
      const result = await processActionIntent(intent as ActionIntent, options);
      return ok(result);
    }

    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;

    if (action === 'delete') {
      const targetId = String(body.projectId || body.id || name || '');
      if (!targetId) return err('BAD_REQUEST', 'Project ID is required for deletion.', { status: 400 });
      return deleteProject(supabase, user.id, tenantId, targetId, options);
    }

    if (!finalGitRepo || !/^https:\/\/(github\.com|gitlab\.com|bitbucket\.org)\/[\w.-]+\/[\w.-]+/.test(finalGitRepo)) {
      return err('BAD_REQUEST', 'A valid git repository URL (HTTPS) is required.', { status: 400 });
    }

    const projectName = name || finalGitRepo.split('/').pop()?.replace(/\.git$/, '') || `project-${Date.now().toString().slice(-4)}`;
    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: { id: user.id, type: 'user', tenantId, roles: ['tenant_developer'] },
      targetService: 'compute',
      actionVerb: 'create',
      resourceUri: `compute://pages/projects/${projectName}`,
      parameters: { name: projectName, gitRepo: finalGitRepo, branch, buildCommand, outputDir, domain: domain || null },
      idempotencyKey: `pages_create_${Date.now()}_${projectName}`,
      createdAt: new Date().toISOString(),
    };
    const gatewayResult = await processActionIntent(actionIntent, {
      ...options,
      tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 1 as const }],
    });
    if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

    const { data: inserted, error: insertError } = await supabase
      .from('cloud_pages_projects')
      .insert({
        user_id: user.id,
        tenant_id: tenantId,
        name: projectName,
        git_repo: finalGitRepo,
        branch,
        build_command: buildCommand,
        output_dir: outputDir,
        domain: domain || null,
        status: 'idle',
      })
      .select('*')
      .single();
    if (insertError || !inserted) {
      return err('PERSIST_FAILED', persistMessage(insertError?.code), { status: 503 });
    }

    return ok({
      status: 'executed',
      project: mapProject(inserted as Record<string, unknown>),
      message: 'The project was recorded. No builder is attached, so the site is not live.',
      gateway: gatewayResult,
    });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { projectId, id, options = {}, intent } = body;
    const targetId = String(projectId || id || '');
    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to request a deployment.', { status: 401 });
    if (intent) return ok(await processActionIntent(intent as ActionIntent, options));
    if (!targetId) return err('BAD_REQUEST', 'Project ID is required.', { status: 400 });

    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;
    let projectQuery = supabase.from('cloud_pages_projects').select('id, name').eq('user_id', user.id);
    projectQuery = isUuid(targetId) ? projectQuery.eq('id', targetId) : projectQuery.eq('name', targetId);
    const { data: project, error: projectError } = await projectQuery.maybeSingle();
    if (projectError) return err('PERSIST_FAILED', 'The project could not be read.', { status: 503 });
    if (!project) return err('NOT_FOUND', 'Pages project not found.', { status: 404 });

    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: { id: user.id, type: 'user', tenantId, roles: ['tenant_developer'] },
      targetService: 'compute',
      actionVerb: 'deploy',
      resourceUri: `compute://pages/projects/${project.id}/deployments`,
      parameters: { projectId: project.id },
      idempotencyKey: `pages_dep_${Date.now()}_${project.id}`,
      createdAt: new Date().toISOString(),
    };
    const gatewayResult = await processActionIntent(actionIntent, {
      ...options,
      tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 1 as const }],
    });
    if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

    const note = 'No builder is attached. This row records the request only.';
    const { data: inserted, error: insertError } = await supabase
      .from('cloud_deployments')
      .insert({
        project_id: project.id,
        user_id: user.id,
        status: 'queued',
        logs: note,
      })
      .select('id, status, created_at, commit_sha, logs')
      .single();
    if (insertError || !inserted) {
      return err('PERSIST_FAILED', 'The deployment request was not saved.', { status: 503 });
    }

    return ok({
      status: 'executed',
      deployment: {
        id: inserted.id,
        commitHash: inserted.commit_sha || null,
        commitMessage: null,
        status: inserted.status,
        createdAt: inserted.created_at,
      },
      message: note,
      gateway: gatewayResult,
    });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

async function deleteProject(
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
    resourceUri: `compute://pages/projects/${targetId}`,
    parameters: { projectId: targetId },
    idempotencyKey: `pages_del_${Date.now()}_${targetId}`,
    createdAt: new Date().toISOString(),
  };
  const gatewayResult = await processActionIntent(actionIntent, {
    ...options,
    tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 1 }],
  });
  if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

  let query = supabase.from('cloud_pages_projects').delete().eq('user_id', userId);
  query = isUuid(targetId) ? query.eq('id', targetId) : query.eq('name', targetId);
  const { data, error } = await query.select('id');
  if (error) return err('PERSIST_FAILED', 'The project was not deleted.', { status: 503 });
  if (!data || data.length === 0) return err('NOT_FOUND', 'Pages project not found.', { status: 404 });
  return ok({ message: 'Project deleted.', gateway: gatewayResult });
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = String(searchParams.get('id') || searchParams.get('projectId') || body.id || body.projectId || '');
    if (!id) return err('BAD_REQUEST', 'Project ID is required for deletion.', { status: 400 });
    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete a Pages project.', { status: 401 });
    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;
    return deleteProject(supabase, user.id, tenantId, id, body.options || {});
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}
