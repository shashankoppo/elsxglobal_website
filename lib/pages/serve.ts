import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import {
  candidatePagesPaths,
  inspectPagesAssets,
  readPagesAsset,
  resolvePagesRequestPath,
} from '@/lib/pages/assets';
import { sanitizeProjectName } from '@/lib/pages/inventory';
import {
  findPagesFunction,
  pagesEnvValues,
  parsePagesEnv,
  parsePagesFunctions,
  sanitizePagesFunctionName,
} from '@/lib/pages/functions';
import { invokeWorkerScript, readInvokeBody } from '@/lib/workers/invoke';
import { sql } from '@/lib/zerotrust/db';
import { applySpeedToResponse } from '@/lib/catalog/deliveryRuntime';

type ProjectRow = {
  id: string;
  user_id: string | null;
  name: string;
  status: string | null;
  domain: string | null;
  branch: string | null;
  functions?: unknown;
  env_vars?: unknown;
};

type DeploymentRow = {
  id: string;
  status: string | null;
  created_at: string | null;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wantsJson(request: Request): boolean {
  const accept = (request.headers.get('accept') || '').toLowerCase();
  return accept.includes('application/json') && !accept.includes('text/html');
}

function htmlResponse(status: number, title: string, paragraphs: string[]): Response {
  const body = paragraphs.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: Georgia, serif; max-width: 40rem; margin: 3rem auto; padding: 0 1.25rem; color: #1b1b1b; line-height: 1.5; }
    h1 { font-size: 1.4rem; }
    code { font-family: ui-monospace, Consolas, monospace; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${body}
</body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function jsonError(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

async function withPagesSpeed(project: ProjectRow, request: Request, response: Response): Promise<Response> {
  const tenantId = String(project.user_id || '');
  if (!tenantId) return response;
  return applySpeedToResponse({
    userId: tenantId,
    url: request.url,
    extraHosts: project.domain ? [String(project.domain)] : [],
    request,
    response,
  });
}

async function loadProject(name: string): Promise<
  | { ok: true; project: ProjectRow }
  | { ok: false; status: number; error: string }
> {
  let projects: ProjectRow[] = [];
  try {
    projects = await sql<ProjectRow>(
      `SELECT id, user_id, name, status, domain, branch, functions, env_vars FROM public.cloud_pages_projects WHERE name = $1`,
      [name],
    );
  } catch {
    projects = await sql<ProjectRow>(
      `SELECT id, user_id, name, status, domain, branch FROM public.cloud_pages_projects WHERE name = $1`,
      [name],
    );
  }
  if (projects.length === 0) return { ok: false, status: 404, error: 'Pages project not found.' };
  if (projects.length > 1) {
    return { ok: false, status: 409, error: 'This Pages project name is not unique on this deployment.' };
  }
  return { ok: true, project: projects[0] };
}

async function latestDeployment(projectId: string): Promise<DeploymentRow | null> {
  const rows = await sql<DeploymentRow>(
    `SELECT id, status, created_at FROM public.cloud_deployments WHERE project_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [projectId],
  );
  return rows[0] || null;
}

async function statusPayload(project: ProjectRow) {
  const deployment = await latestDeployment(project.id);
  const assets = project.user_id
    ? await inspectPagesAssets({ projectId: project.id, tenantId: String(project.user_id) })
    : { stored: false, fileCount: 0, hasIndex: false, deploymentId: null };
  return {
    project: project.name,
    status: project.status || 'recorded',
    hostname: project.domain || null,
    branch: project.branch || null,
    preview: `/p/${project.name}/`,
    statusUrl: `/p/${project.name}/__status`,
    assets: {
      stored: assets.stored,
      fileCount: assets.fileCount,
      hasIndex: assets.hasIndex,
      deploymentId: assets.deploymentId,
    },
    deployment: deployment
      ? { id: deployment.id, status: deployment.status, createdAt: deployment.created_at }
      : null,
  };
}

function missingProject(request: Request, status: number, error: string): Response {
  if (wantsJson(request)) return jsonError(status, error);
  return htmlResponse(status, 'Pages project not found', [error, 'No hosted files are served for this name.']);
}

function missingAssets(request: Request, projectName: string): Response {
  const lines = [
    `No build artifacts are stored for ${projectName}.`,
    'A git remote in inventory is not a published site.',
    'Upload static files that include index.html on deploy to host a site at this URL.',
    `JSON status remains at /p/${projectName}/__status.`,
  ];
  if (wantsJson(request)) {
    return Response.json(
      {
        error: 'No build artifacts are stored for this Pages project.',
        project: projectName,
        assets: { stored: false, fileCount: 0 },
        statusUrl: `/p/${projectName}/__status`,
      },
      { status: 404 },
    );
  }
  return htmlResponse(404, 'No hosted site yet', lines);
}

async function invokePagesFunction(
  request: Request,
  project: ProjectRow,
  rest: string[],
): Promise<Response> {
  const functionName = sanitizePagesFunctionName(rest[0] || '');
  if (!functionName) return jsonError(404, 'Pages function not found.');
  const fn = findPagesFunction(parsePagesFunctions(project.functions), functionName);
  if (!fn) return jsonError(404, 'Pages function not found.');
  try {
    const inbound = await readInvokeBody(request);
    const response = await invokeWorkerScript(fn.script, inbound, pagesEnvValues(parsePagesEnv(project.env_vars)));
    const headers = new Headers(response.headers);
    headers.set('x-vaulthost-pages-function', fn.name);
    headers.set('x-vaulthost-pages-runtime', 'in-process-vm');
    headers.set('x-vaulthost-pages-fleet', 'false');
    return new Response(request.method === 'HEAD' ? null : response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'BODY_TOO_LARGE') return jsonError(413, 'Request body is too large.');
    if (code === 'WORKER_TIMEOUT') return jsonError(504, 'The Pages function timed out.');
    return jsonError(503, 'The Pages function could not be invoked.');
  }
}

export async function servePagesRequest(
  request: Request,
  rawName: string,
  pathParts: string[] | undefined,
): Promise<Response> {
  const ip = clientIpFromHeaders(request.headers);
  const limited = consumeRateLimit(`pages-http:${ip}`, { limit: 60, windowMs: 60_000 });
  if (!limited.ok) return jsonError(429, 'Too many requests. Retry shortly.');

  const name = sanitizeProjectName(rawName);
  if (!name) return missingProject(request, 404, 'Pages project not found.');

  const resolved = resolvePagesRequestPath(pathParts);
  const jsonOnly = resolved.status || wantsJson(request);
  if (!resolved.status && pathParts && pathParts.length > 0 && !resolved.relative) {
    if (jsonOnly) return jsonError(404, 'That asset path is not valid.');
    return htmlResponse(404, 'Asset not found', ['That asset path is not valid.']);
  }

  try {
    const loaded = await loadProject(name);
    if (!loaded.ok) {
      if (jsonOnly) return jsonError(loaded.status, loaded.error);
      return missingProject(request, loaded.status, loaded.error);
    }
    const project = loaded.project;
    const parts = (pathParts || []).map((part) => decodeURIComponent(part)).filter(Boolean);

    if (parts[0] === 'functions') {
      return withPagesSpeed(project, request, await invokePagesFunction(request, project, parts.slice(1)));
    }

    if (resolved.status || (wantsJson(request) && (!pathParts || pathParts.length === 0))) {
      return withPagesSpeed(project, request, Response.json(await statusPayload(project)));
    }

    const tenantId = String(project.user_id || '');
    if (!tenantId) return missingAssets(request, project.name);

    const assets = await inspectPagesAssets({ projectId: project.id, tenantId });
    if (!assets.stored) {
      if (jsonOnly) {
        return withPagesSpeed(
          project,
          request,
          Response.json(
            {
              error: 'No build artifacts are stored for this Pages project.',
              project: project.name,
              assets: { stored: false, fileCount: 0 },
              statusUrl: `/p/${project.name}/__status`,
            },
            { status: 404 },
          ),
        );
      }
      return withPagesSpeed(project, request, missingAssets(request, project.name));
    }

    const acceptHtml = (request.headers.get('accept') || '').toLowerCase().includes('text/html');
    const requested = resolved.relative || 'index.html';
    for (const candidate of candidatePagesPaths(requested, acceptHtml)) {
      const file = await readPagesAsset({
        projectId: project.id,
        tenantId,
        relativePath: candidate,
      });
      if (!file) continue;
      const headers = {
        'Content-Type': file.contentType,
        'Cache-Control': 'public, max-age=60',
      };
      if (request.method === 'HEAD') {
        return new Response(null, { status: 200, headers });
      }
      return withPagesSpeed(
        project,
        request,
        new Response(new Uint8Array(file.body), { status: 200, headers }),
      );
    }

    if (jsonOnly) return withPagesSpeed(project, request, jsonError(404, 'Asset not found.'));
    return withPagesSpeed(
      project,
      request,
      htmlResponse(404, 'Asset not found', [
        `No stored file matches /p/${project.name}/${requested}.`,
        `JSON status remains at /p/${project.name}/__status.`,
      ]),
    );
  } catch {
    if (resolved.status || wantsJson(request)) return jsonError(503, 'The Pages project could not be reached.');
    return htmlResponse(503, 'Pages unavailable', ['The Pages project could not be reached.']);
  }
}
