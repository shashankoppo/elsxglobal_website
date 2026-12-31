export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import {
  listCloudDeskOwnerIds,
  refuseUnlessCloudOperator,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import {
  filesFromFormData,
  inspectPagesAssets,
  parsePagesAssetPayload,
  persistPagesAssets,
  removePagesAssets,
  type PagesAssetFile,
} from '@/lib/pages/assets';
import { CoolifyClient } from '@/lib/pages/coolify';
import {
  MAX_DEPLOYMENTS,
  backendCopy,
  deployRequestNote,
  deploymentStatus,
  deploymentStatusLabel,
  deploymentsCopy,
  inventoryStatusLabel,
  isUuid,
  logsCopy,
  meterCopy,
  nameFromGitRepo,
  probePagesBuilder,
  projectStatus,
  runtimeStatusLabel,
  sanitizeBranch,
  sanitizeBuildCommand,
  sanitizeDomain,
  sanitizeGitRepo,
  sanitizeOutputDir,
  sanitizeProjectName,
  splitStoredLogs,
  storedDomain,
  type BuilderProbe,
  type DeploymentStatus,
  type ProjectStatus,
} from '@/lib/pages/inventory';
import {
  findPagesFunction,
  pagesEnvValues,
  parsePagesEnv,
  parsePagesFunctions,
  publicPagesEnv,
  removePagesEnv,
  removePagesFunction,
  upsertPagesEnv,
  upsertPagesFunction,
} from '@/lib/pages/functions';
import { invokeWorkerScript } from '@/lib/workers/invoke';

export interface DeploymentInfo {
  id: string;
  projectId: string;
  commitHash: string | null;
  status: DeploymentStatus;
  statusLabel: string;
  createdAt: string;
  completedAt: string | null;
}

export interface PagesProject {
  id: string;
  name: string;
  gitRepo: string;
  branch: string;
  buildCommand: string | null;
  outputDir: string | null;
  domain: string | null;
  domainHref: string | null;
  domainPublished: boolean;
  status: ProjectStatus;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  latestDeployment: DeploymentInfo | null;
  lastDeployAt: string | null;
  createdAt: string;
}

type ProjectRow = {
  id: string;
  user_id?: string | null;
  name: string;
  git_repo?: string | null;
  branch?: string | null;
  build_command?: string | null;
  output_dir?: string | null;
  domain?: string | null;
  status?: string | null;
  last_deploy_at?: string | null;
  created_at?: string | null;
  functions?: unknown;
  env_vars?: unknown;
};

type DeploymentRow = {
  id: string;
  project_id: string;
  status?: string | null;
  commit_sha?: string | null;
  logs?: string | null;
  created_at?: string | null;
  completed_at?: string | null;
};

type GatewayOptions = {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  intentId?: string;
};

const PROJECT_SELECT =
  'id, user_id, name, git_repo, branch, build_command, output_dir, domain, status, last_deploy_at, created_at';
const PROJECT_SELECT_RUNTIME = `${PROJECT_SELECT}, functions, env_vars`;
const DEPLOYMENT_SELECT = 'id, project_id, status, commit_sha, logs, created_at, completed_at';

async function sessionUser(req?: NextRequest) {
  const supabase = createServerClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

function persistMessage(code?: string) {
  if (code === '23505') return 'That project name is already recorded.';
  return 'The project record was not saved.';
}

function mapDeployment(row: DeploymentRow, probe: BuilderProbe): DeploymentInfo {
  const status = deploymentStatus(row.status);
  return {
    id: row.id,
    projectId: row.project_id,
    commitHash: row.commit_sha ? String(row.commit_sha) : null,
    status,
    statusLabel: deploymentStatusLabel(status, probe),
    createdAt: row.created_at || '',
    completedAt: row.completed_at || null,
  };
}

function mapProject(row: ProjectRow, probe: BuilderProbe, latest: DeploymentInfo | null): PagesProject {
  const status = projectStatus(row.status);
  const domain = storedDomain(row.domain);
  return {
    id: row.id,
    name: String(row.name || ''),
    gitRepo: String(row.git_repo || ''),
    branch: String(row.branch || 'main'),
    buildCommand: row.build_command ? String(row.build_command) : null,
    outputDir: row.output_dir ? String(row.output_dir) : null,
    domain: domain.hostname,
    domainHref: domain.href,
    domainPublished: domain.published,
    status,
    inventoryStatusLabel: inventoryStatusLabel(status, domain),
    runtimeStatusLabel: runtimeStatusLabel(probe, status),
    latestDeployment: latest,
    lastDeployAt: latest?.createdAt || row.last_deploy_at || null,
    createdAt: row.created_at || '',
  };
}

async function ownedProject(
  supabase: ReturnType<typeof createServerClient>,
  userIds: string | string[],
  key: string,
  runtime = false,
) {
  const ids = Array.isArray(userIds) ? userIds : [userIds];
  let query = supabase
    .from('cloud_pages_projects')
    .select(runtime ? PROJECT_SELECT_RUNTIME : PROJECT_SELECT)
    .in('user_id', ids);
  query = isUuid(key) ? query.eq('id', key) : query.eq('name', key);
  const first = await query.maybeSingle();
  if (!runtime || !first.error) return { data: (first.data as ProjectRow | null) || null, error: first.error };
  let fallback = supabase.from('cloud_pages_projects').select(PROJECT_SELECT).in('user_id', ids);
  fallback = isUuid(key) ? fallback.eq('id', key) : fallback.eq('name', key);
  const second = await fallback.maybeSingle();
  return { data: (second.data as ProjectRow | null) || null, error: second.error };
}

async function ownedDeployments(
  supabase: ReturnType<typeof createServerClient>,
  userIds: string | string[],
  projectIds: string[],
) {
  const ids = Array.isArray(userIds) ? userIds : [userIds];
  if (projectIds.length === 0) return { rows: [] as DeploymentRow[], error: null };
  const { data, error } = await supabase
    .from('cloud_deployments')
    .select(DEPLOYMENT_SELECT)
    .in('user_id', ids)
    .in('project_id', projectIds)
    .order('created_at', { ascending: false })
    .limit(MAX_DEPLOYMENTS);
  return { rows: ((data || []) as DeploymentRow[]), error };
}

function latestByProject(rows: DeploymentRow[], probe: BuilderProbe) {
  const latest = new Map<string, DeploymentInfo>();
  for (const row of rows) {
    if (!latest.has(row.project_id)) latest.set(row.project_id, mapDeployment(row, probe));
  }
  return latest;
}

function intentFor(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  intentId?: string,
): ActionIntent {
  const safeId =
    intentId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intentId)
      ? intentId
      : crypto.randomUUID();
  return {
    intentId: safeId,
    actor: { id: userId, type: 'user', tenantId: userId, roles: ['tenant_developer'] },
    targetService: 'compute',
    actionVerb: verb,
    resourceUri,
    parameters,
    idempotencyKey: `${verb}_${safeId}`,
    createdAt: new Date().toISOString(),
  };
}

async function gatewayOrContinue(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  options?: GatewayOptions,
) {
  const result = await processActionIntent(intentFor(userId, verb, resourceUri, parameters, options?.intentId), {
    confirmationToken: options?.confirmationToken,
    stepUpAuthToken: options?.stepUpAuthToken,
  });
  if (result.status !== 'executed') {
    return { pending: ok(result, { status: result.status === 'require_step_up_auth' ? 401 : 202 }) };
  }
  return { result };
}

function listStats(projects: PagesProject[]) {
  return {
    totalProjects: projects.length,
    recorded: projects.filter((item) => item.status !== 'error').length,
    withStoredHostname: projects.filter((item) => item.domainPublished).length,
    storedDeployments: projects.filter((item) => item.latestDeployment).length,
  };
}

export async function GET(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to read Pages projects.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'pages');
    if (unpaid) return unpaid;

    const { searchParams } = new URL(req.url);
    const projectKey = searchParams.get('id') || searchParams.get('projectId') || searchParams.get('name');
    const action = searchParams.get('action');
    const probe = await probePagesBuilder();
    const backend = backendCopy(probe);
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);

    if (action === 'logs') {
      if (!projectKey) return err('BAD_REQUEST', 'Project ID is required.', { status: 400 });
      const { data: project, error: projectError } = await ownedProject(supabase, ownerIds, projectKey);
      if (projectError) return err('PERSIST_FAILED', 'Projects could not be read.', { status: 503 });
      if (!project) return err('NOT_FOUND', 'Pages project not found.', { status: 404 });
      const { rows, error: logError } = await ownedDeployments(supabase, ownerIds, [project.id]);
      if (logError) return err('PERSIST_FAILED', 'Build logs could not be read.', { status: 503 });
      const logs = splitStoredLogs(rows[0]?.logs);
      return ok({
        projectId: project.id,
        logs,
        logsMeta: logsCopy(logs.length > 0),
        builder: backend,
      });
    }

    const { data, error } = await supabase
      .from('cloud_pages_projects')
      .select(PROJECT_SELECT)
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Projects could not be read.', { status: 503 });

    const projectRows = (data || []) as ProjectRow[];
    const { rows: deploymentRows, error: deploymentError } = await ownedDeployments(
      supabase,
      ownerIds,
      projectRows.map((row) => row.id),
    );
    if (deploymentError) return err('PERSIST_FAILED', 'Deployments could not be read.', { status: 503 });

    const latest = latestByProject(deploymentRows, probe);
    const projects = projectRows.map((row) => mapProject(row, probe, latest.get(row.id) || null));

    if (projectKey) {
      const match = projects.find((item) => item.id === projectKey || item.name === projectKey);
      if (!match) return err('NOT_FOUND', 'Pages project not found.', { status: 404 });
      const matchRow = projectRows.find((row) => row.id === match.id);
      const deployments = deploymentRows
        .filter((row) => row.project_id === match.id)
        .map((row) => mapDeployment(row, probe));
      const logs = splitStoredLogs(deploymentRows.find((row) => row.project_id === match.id)?.logs);
      const { data: runtimeRow } = await ownedProject(supabase, ownerIds, match.id, true);
      const functions = parsePagesFunctions(runtimeRow?.functions);
      const env = publicPagesEnv(parsePagesEnv(runtimeRow?.env_vars));
      return ok({
        project: match,
        deployments,
        deploymentsMeta: deploymentsCopy(deployments.length),
        logs,
        logsMeta: logsCopy(logs.length > 0),
        functions,
        env,
        backend,
        meters: meterCopy(),
        assets: await inspectPagesAssets({
          projectId: match.id,
          tenantId: String(matchRow?.user_id || user.id),
          supabase: supabase as unknown as Parameters<typeof inspectPagesAssets>[0]['supabase'],
        }),
        user: { id: user.id, email: user.email },
      });
    }

    return ok({
      projects,
      stats: listStats(projects),
      backend,
      meters: meterCopy(),
      user: { id: user.id, email: user.email },
    });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      return publishMultipart(req);
    }
    const parsed = await req.json().catch(() => null);
    if (!parsed || typeof parsed !== 'object') {
      return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    }
    const body = parsed as Record<string, unknown>;
    const action = String(body.action || 'create').toLowerCase();
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to change a Pages project.', { status: 401 });

    if (body.intent) {
      return err(
        'BAD_REQUEST',
        'Submit Pages actions on this endpoint. Actor identity is taken from the signed-in session.',
        { status: 400 },
      );
    }

    const options = (body.options || {}) as GatewayOptions;
    const probe = await probePagesBuilder();
    const backend = backendCopy(probe);

    if (action === 'create' || action === 'create_project') {
      const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockIfUnpaidCreate(user, 'create_pages_project', { category: 'pages' });
      if (blocked) return blocked;

      const gitRepo = sanitizeGitRepo(body.gitRepo || body.repoUrl);
      if (!gitRepo) {
        return err('BAD_REQUEST', 'A HTTPS git repository URL with owner and name is required.', { status: 400 });
      }
      const name = sanitizeProjectName(body.name) || (body.name ? null : nameFromGitRepo(gitRepo));
      if (!name) {
        return err('BAD_REQUEST', 'Project name must be 2–63 characters of letters, numbers, or hyphen.', { status: 400 });
      }
      const branch = sanitizeBranch(body.branch);
      if (!branch) return err('BAD_REQUEST', 'Branch must be a plain git ref without spaces or parent paths.', { status: 400 });
      const buildCommand = sanitizeBuildCommand(body.buildCommand);
      if (!buildCommand) return err('BAD_REQUEST', 'Build command must be a single line up to 200 characters.', { status: 400 });
      const outputDir = sanitizeOutputDir(body.outputDir);
      if (!outputDir) return err('BAD_REQUEST', 'Output directory must be a relative path without parent segments.', { status: 400 });
      const domain = sanitizeDomain(body.domain);
      if (domain === undefined) return err('BAD_REQUEST', 'Custom hostname must be a domain name without a path.', { status: 400 });

      const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
      if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
      const ownerId = created.ownerId;

      const { data: existing } = await supabase
        .from('cloud_pages_projects')
        .select('id')
        .eq('user_id', ownerId)
        .eq('name', name)
        .maybeSingle();
      if (existing) return err('CONFLICT', 'That project name is already on this account.', { status: 409 });

      const gate = await gatewayOrContinue(
        user.id,
        'create',
        `compute://pages/projects/${name}`,
        { name, gitRepo, branch, buildCommand, outputDir, domain },
        options,
      );
      if (gate.pending) return gate.pending;

      const { data: inserted, error: insertError } = await supabase
        .from('cloud_pages_projects')
        .insert({
          user_id: ownerId,
          tenant_id: ownerId,
          name,
          git_repo: gitRepo,
          branch,
          build_command: buildCommand,
          output_dir: outputDir,
          domain,
          status: 'idle',
        })
        .select(PROJECT_SELECT)
        .single();
      if (insertError || !inserted) {
        return err(insertError?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED', persistMessage(insertError?.code), {
          status: insertError?.code === '23505' ? 409 : 503,
        });
      }

      return ok({
        status: 'executed',
        project: mapProject(inserted as ProjectRow, probe, null),
        backend,
        meters: meterCopy(),
        message: 'The project was recorded. No builder deploy ran, and no preview URL was issued.',
        gateway: gate.result,
      });
    }

    if (action === 'update' || action === 'update_project') {
      const key = String(body.projectId || body.id || '');
      if (!key) return err('BAD_REQUEST', 'Project ID is required.', { status: 400 });
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const { data: existing, error: readError } = await ownedProject(supabase, ownerIds, key);
      if (readError) return err('PERSIST_FAILED', 'The project could not be read.', { status: 503 });
      if (!existing) return err('NOT_FOUND', 'Pages project not found.', { status: 404 });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(existing.user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
      const projectOwnerId = String(existing.user_id || user.id);

      const branch = body.branch === undefined ? existing.branch || 'main' : sanitizeBranch(body.branch);
      if (!branch) return err('BAD_REQUEST', 'Branch must be a plain git ref without spaces or parent paths.', { status: 400 });
      const buildCommand =
        body.buildCommand === undefined ? existing.build_command || 'npm run build' : sanitizeBuildCommand(body.buildCommand);
      if (!buildCommand) return err('BAD_REQUEST', 'Build command must be a single line up to 200 characters.', { status: 400 });
      const outputDir =
        body.outputDir === undefined ? existing.output_dir || '.next' : sanitizeOutputDir(body.outputDir);
      if (!outputDir) return err('BAD_REQUEST', 'Output directory must be a relative path without parent segments.', { status: 400 });
      const domain = body.domain === undefined ? sanitizeDomain(existing.domain) : sanitizeDomain(body.domain);
      if (domain === undefined) return err('BAD_REQUEST', 'Custom hostname must be a domain name without a path.', { status: 400 });

      const gate = await gatewayOrContinue(
        user.id,
        'update',
        `compute://pages/projects/${existing.id}`,
        { projectId: existing.id, branch, buildCommand, outputDir, domain },
        options,
      );
      if (gate.pending) return gate.pending;

      const { data: updated, error: updateError } = await supabase
        .from('cloud_pages_projects')
        .update({
          branch,
          build_command: buildCommand,
          output_dir: outputDir,
          domain,
        })
        .eq('id', existing.id)
        .eq('user_id', projectOwnerId)
        .select(PROJECT_SELECT)
        .single();
      if (updateError || !updated) return err('PERSIST_FAILED', 'The project settings were not saved.', { status: 503 });

      const { rows } = await ownedDeployments(supabase, projectOwnerId, [existing.id]);
      const latest = rows[0] ? mapDeployment(rows[0], probe) : null;
      return ok({
        status: 'executed',
        project: mapProject(updated as ProjectRow, probe, latest),
        message: 'Inventory settings saved. A stored hostname is not a published site.',
        gateway: gate.result,
      });
    }

    if (action === 'deploy' || action === 'request_deploy' || action === 'upload_assets' || action === 'publish') {
      return recordDeploy(req, body, options);
    }

    if (action === 'delete' || action === 'delete_project') {
      const key = String(body.projectId || body.id || body.name || '');
      if (!key) return err('BAD_REQUEST', 'Project ID is required for deletion.', { status: 400 });
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      return deleteOwnedProject(supabase, user.id, ownerIds, key, options);
    }

    if (
      action === 'save_function' ||
      action === 'delete_function' ||
      action === 'invoke_function' ||
      action === 'save_env' ||
      action === 'delete_env'
    ) {
      return mutatePagesRuntime(supabase, user.id, body, action, options);
    }

    return err('BAD_REQUEST', `Unsupported action: ${action}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const parsed = await req.json().catch(() => null);
    if (!parsed || typeof parsed !== 'object') {
      return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    }
    const body = parsed as Record<string, unknown>;
    if (body.intent) {
      return err(
        'BAD_REQUEST',
        'Submit Pages actions on this endpoint. Actor identity is taken from the signed-in session.',
        { status: 400 },
      );
    }
    return recordDeploy(req, body, (body.options || {}) as GatewayOptions);
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

function assetsFromDeployBody(body: Record<string, unknown>): { ok: true; files: PagesAssetFile[] } | { ok: false; message: string } {
  if (typeof body.html === 'string' && body.html.trim() && body.files == null) {
    return parsePagesAssetPayload([{ path: 'index.html', content: body.html, encoding: 'utf8' }]);
  }
  return parsePagesAssetPayload(body.files);
}

async function optionalCoolifyNote(
  supabase: ReturnType<typeof createServerClient>,
  projectId: string,
  probe: BuilderProbe,
): Promise<string | null> {
  if (!probe.configured || !probe.reachable) return null;
  try {
    const { data } = await supabase
      .from('cloud_pages_projects')
      .select('coolify_project_id')
      .eq('id', projectId)
      .maybeSingle();
    const coolifyId = data && typeof data === 'object' ? String((data as { coolify_project_id?: string }).coolify_project_id || '') : '';
    if (!coolifyId) return 'Builder answered. No Coolify application id is stored, so no remote build was started.';
    const client = new CoolifyClient();
    const triggered = await client.triggerDeploy(coolifyId);
    if (!triggered.success) {
      return 'Builder answered. The optional Coolify deploy request was not accepted. Stored files, if any, are still served from this process.';
    }
    return 'Optional Coolify deploy was requested. /p/ still serves only files stored on this deployment.';
  } catch {
    return 'Builder probe succeeded. Optional Coolify was not used for file serving.';
  }
}

async function publishMultipart(req: NextRequest) {
  const { user } = await sessionUser(req);
  if (!user) return err('UNAUTHORIZED', 'Sign in to publish Pages files.', { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return err('BAD_REQUEST', 'Multipart form data is required.', { status: 400 });
  const parsedFiles = await filesFromFormData(form);
  if (!parsedFiles.ok) return err('BAD_REQUEST', parsedFiles.message, { status: 400 });
  if (parsedFiles.files.length === 0) {
    return err('BAD_REQUEST', 'Upload at least index.html to publish a site.', { status: 400 });
  }
  const projectId = String(form.get('projectId') || form.get('id') || '');
  return recordDeploy(
    req,
    { action: 'publish', projectId, files: [] },
    {},
    parsedFiles.files,
  );
}

async function recordDeploy(
  req: NextRequest,
  body: Record<string, unknown>,
  options: GatewayOptions,
  uploadedFiles?: PagesAssetFile[],
) {
  const { supabase, user } = await sessionUser(req);
  if (!user) return err('UNAUTHORIZED', 'Sign in to request a deployment.', { status: 401 });

  const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
  const blocked = await blockIfUnpaidCreate(user, 'deploy_pages_project', { category: 'pages' });
  if (blocked) return blocked;

  const key = String(body.projectId || body.id || '');
  if (!key) return err('BAD_REQUEST', 'Project ID is required.', { status: 400 });
  const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
  const { data: project, error: projectError } = await ownedProject(supabase, ownerIds, key);
  if (projectError) return err('PERSIST_FAILED', 'The project could not be read.', { status: 503 });
  if (!project) return err('NOT_FOUND', 'Pages project not found.', { status: 404 });
  const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(project.user_id || user.id));
  if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
  const projectOwnerId = String(project.user_id || user.id);

  const parsedFiles = uploadedFiles ? { ok: true as const, files: uploadedFiles } : assetsFromDeployBody(body);
  if (!parsedFiles.ok) return err('BAD_REQUEST', parsedFiles.message, { status: 400 });
  const files = parsedFiles.files;

  const probe = await probePagesBuilder();
  const gate = await gatewayOrContinue(
    user.id,
    'deploy',
    `compute://pages/projects/${project.id}/deployments`,
    { projectId: project.id, fileCount: files.length },
    options,
  );
  if (gate.pending) return gate.pending;

  const coolifyNote = await optionalCoolifyNote(supabase, project.id, probe);
  const note = files.length > 0
    ? `Static files received for in-process hosting at /p/${project.name}/. This is not a global CDN publish.`
    : deployRequestNote(probe);
  const { data: inserted, error: insertError } = await supabase
    .from('cloud_deployments')
    .insert({
      project_id: project.id,
      user_id: projectOwnerId,
      status: files.length > 0 ? 'building' : 'queued',
      logs: [note, coolifyNote].filter(Boolean).join('\n'),
    })
    .select(DEPLOYMENT_SELECT)
    .single();
  if (insertError || !inserted) {
    return err('PERSIST_FAILED', 'The deployment request was not saved.', { status: 503 });
  }

  if (files.length > 0) {
    const stored = await persistPagesAssets({
      supabase: supabase as unknown as Parameters<typeof persistPagesAssets>[0]['supabase'],
      tenantId: projectOwnerId,
      projectId: project.id,
      deploymentId: String(inserted.id),
      files,
    });
    if (!stored.ok) {
      await supabase
        .from('cloud_deployments')
        .update({
          status: 'failed',
          logs: `${note}\n${stored.message}`,
          completed_at: new Date().toISOString(),
        })
        .eq('id', inserted.id)
        .eq('user_id', projectOwnerId);
      return err('STORE_FAILED', stored.message, { status: 503 });
    }

    const storedNote = `Stored ${stored.fileCount} file(s) on this deployment (${stored.store}). Open /p/${project.name}/ to read the hosted site.`;
    const { data: completed } = await supabase
      .from('cloud_deployments')
      .update({
        status: 'success',
        logs: [note, coolifyNote, storedNote].filter(Boolean).join('\n'),
        completed_at: new Date().toISOString(),
      })
      .eq('id', inserted.id)
      .eq('user_id', projectOwnerId)
      .select(DEPLOYMENT_SELECT)
      .single();

    await supabase
      .from('cloud_pages_projects')
      .update({
        last_deploy_at: inserted.created_at || new Date().toISOString(),
        status: 'live',
      })
      .eq('id', project.id)
      .eq('user_id', projectOwnerId);

    return ok({
      status: 'executed',
      deployment: mapDeployment((completed || { ...inserted, status: 'success' }) as DeploymentRow, probe),
      assets: { stored: true, fileCount: stored.fileCount, preview: `/p/${project.name}/` },
      message: storedNote,
      backend: backendCopy(probe),
      gateway: gate.result,
    });
  }

  await supabase
    .from('cloud_pages_projects')
    .update({ last_deploy_at: inserted.created_at || new Date().toISOString() })
    .eq('id', project.id)
    .eq('user_id', projectOwnerId);

  return ok({
    status: 'executed',
    deployment: mapDeployment(inserted as DeploymentRow, probe),
    assets: { stored: false, fileCount: 0, preview: `/p/${project.name}/` },
    message: note,
    backend: backendCopy(probe),
    gateway: gate.result,
  });
}

async function mutatePagesRuntime(
  supabase: ReturnType<typeof createServerClient>,
  userId: string,
  body: Record<string, unknown>,
  action: string,
  options: GatewayOptions,
) {
  const key = String(body.projectId || body.id || '');
  if (!key) return err('BAD_REQUEST', 'Project ID is required.', { status: 400 });
  const ownerIds = await listCloudDeskOwnerIds(supabase, userId);
  const { data: existing, error: readError } = await ownedProject(supabase, ownerIds, key, true);
  if (readError) return err('PERSIST_FAILED', 'The project could not be read.', { status: 503 });
  if (!existing) return err('NOT_FOUND', 'Pages project not found.', { status: 404 });
  const blockedOp = await refuseUnlessCloudOperator(supabase, userId, String(existing.user_id || userId));
  if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
  const projectOwnerId = String(existing.user_id || userId);
  const functions = parsePagesFunctions(existing.functions);
  const env = parsePagesEnv(existing.env_vars);

  if (action === 'invoke_function') {
    const fn = findPagesFunction(functions, body.name || body.functionName);
    if (!fn) return err('NOT_FOUND', 'That Pages function is not stored on this project.', { status: 404 });
    const method = String(body.method || 'GET').toUpperCase();
    const suffix = String(body.path || '').replace(/^\/+/, '');
    const url = `https://pages.local/p/${existing.name}/functions/${fn.name}${suffix ? `/${suffix}` : ''}`;
    const request = new Request(url, {
      method: method === 'GET' || method === 'HEAD' ? method : method,
      headers: { 'content-type': String(body.contentType || 'text/plain') },
      body: method === 'GET' || method === 'HEAD' ? undefined : String(body.body || ''),
    });
    try {
      const response = await invokeWorkerScript(fn.script, request, pagesEnvValues(env));
      const text = await response.text();
      return ok({
        status: response.status,
        body: text.slice(0, 4000),
        invokePath: `/p/${existing.name}/functions/${fn.name}${suffix ? `/${suffix}` : ''}`,
        runtime: 'in-process-vm',
        fleet: false,
        message: 'The function ran in-process on this deployment.',
      });
    } catch {
      return err('INVOKE_FAILED', 'The Pages function could not be invoked.', { status: 503 });
    }
  }

  const verb = action === 'delete_function' || action === 'delete_env' ? 'delete' : 'update';
  const gate = await gatewayOrContinue(
    userId,
    verb,
    `compute://pages/projects/${existing.id}/${action}`,
    { projectId: existing.id, action },
    options,
  );
  if (gate.pending) return gate.pending;

  let nextFunctions = functions;
  let nextEnv = env;
  let message = 'Pages runtime settings saved.';
  if (action === 'save_function') {
    const saved = upsertPagesFunction(functions, {
      name: body.name || body.functionName,
      route: body.route,
      script: body.script,
    });
    if (!saved.ok) return err('BAD_REQUEST', saved.error, { status: 400 });
    nextFunctions = saved.functions;
    message = `Function ${saved.saved.name} stored. Invoke it at /p/${existing.name}/functions/${saved.saved.name}.`;
  } else if (action === 'delete_function') {
    const removed = removePagesFunction(functions, body.name || body.functionName);
    if (!removed.ok) return err('BAD_REQUEST', removed.error, { status: 400 });
    nextFunctions = removed.functions;
    message = 'Function removed from this project.';
  } else if (action === 'save_env') {
    const saved = upsertPagesEnv(env, { key: body.key, value: body.value, secret: body.secret });
    if (!saved.ok) return err('BAD_REQUEST', saved.error, { status: 400 });
    nextEnv = saved.env;
    message = 'Environment variable saved. Secret values are not listed after save.';
  } else if (action === 'delete_env') {
    const removed = removePagesEnv(env, body.key);
    if (!removed.ok) return err('BAD_REQUEST', removed.error, { status: 400 });
    nextEnv = removed.env;
    message = 'Environment variable removed.';
  }

  const { error: updateError } = await supabase
    .from('cloud_pages_projects')
    .update({ functions: nextFunctions, env_vars: nextEnv })
    .eq('id', existing.id)
    .eq('user_id', projectOwnerId);
  if (updateError) {
    return err(
      'PERSIST_FAILED',
      'Pages functions and environment variables need the additive runtime columns on this deployment.',
      { status: 503 },
    );
  }
  return ok({
    status: 'executed',
    functions: nextFunctions,
    env: publicPagesEnv(nextEnv),
    message,
    gateway: gate.result,
  });
}

async function deleteOwnedProject(
  supabase: ReturnType<typeof createServerClient>,
  userId: string,
  ownerIds: string[],
  key: string,
  options: GatewayOptions,
) {
  const { data: existing, error: readError } = await ownedProject(supabase, ownerIds, key);
  if (readError) return err('PERSIST_FAILED', 'The project could not be read.', { status: 503 });
  if (!existing) return err('NOT_FOUND', 'Pages project not found.', { status: 404 });
  const blockedOp = await refuseUnlessCloudOperator(supabase, userId, String(existing.user_id || userId));
  if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
  const projectOwnerId = String(existing.user_id || userId);

  const gate = await gatewayOrContinue(
    userId,
    'delete',
    `compute://pages/projects/${existing.id}`,
    { projectId: existing.id },
    options,
  );
  if (gate.pending) return gate.pending;

  const { error } = await supabase.from('cloud_pages_projects').delete().eq('id', existing.id).eq('user_id', projectOwnerId);
  if (error) return err('PERSIST_FAILED', 'The project was not deleted.', { status: 503 });
  await removePagesAssets(existing.id);
  return ok({ status: 'executed', message: 'Project inventory deleted.', gateway: gate.result });
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = String(searchParams.get('id') || searchParams.get('projectId') || body.id || body.projectId || '');
    if (!id) return err('BAD_REQUEST', 'Project ID is required for deletion.', { status: 400 });
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete a Pages project.', { status: 401 });
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    return deleteOwnedProject(supabase, user.id, ownerIds, id, (body.options || {}) as GatewayOptions);
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}
