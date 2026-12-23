/**
 * Staff VaultPages operator helpers — inventory mapping only.
 * Never invents preview hosts, CDN deploys, or builder secrets.
 */

import {
  backendCopy,
  deploymentStatus,
  deploymentStatusLabel,
  deploymentsCopy,
  inventoryStatusLabel,
  isUuid,
  logsCopy,
  meterCopy,
  projectStatus,
  runtimeStatusLabel,
  splitStoredLogs,
  storedDomain,
  type BuilderProbe,
  type DeploymentStatus,
  type PagesBuilderCopy,
  type ProjectStatus,
} from '@/lib/pages/inventory';

export type AdminPagesProject = {
  id: string;
  name: string;
  gitRepo: string;
  branch: string;
  buildCommand: string | null;
  outputDir: string | null;
  domain: string | null;
  domainHref: string | null;
  domainPublished: boolean;
  hostnameNote: string;
  status: ProjectStatus;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  createdAt: string;
  lastDeployAt: string | null;
  userId: string;
  tenantId: string;
  ownerEmail: string;
  previewUrl: null;
};

export type AdminPagesDeployment = {
  id: string;
  projectId: string;
  commitHash: string | null;
  status: DeploymentStatus;
  statusLabel: string;
  createdAt: string;
  completedAt: string | null;
};

type ProjectRow = {
  id?: unknown;
  user_id?: unknown;
  tenant_id?: unknown;
  name?: unknown;
  git_repo?: unknown;
  branch?: unknown;
  build_command?: unknown;
  output_dir?: unknown;
  domain?: unknown;
  status?: unknown;
  last_deploy_at?: unknown;
  created_at?: unknown;
};

type DeploymentRow = {
  id?: unknown;
  project_id?: unknown;
  status?: unknown;
  commit_sha?: unknown;
  created_at?: unknown;
  completed_at?: unknown;
};

const SECRET_KEYS = /secret|password|token|credential|access_key|api_key|env_var|coolify/i;

export const PAGES_INVENTORY_LIMIT = 200;

export function stripPagesSecrets<T extends Record<string, unknown>>(row: T): T {
  const out = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out;
}

export function staffGitRemote(raw: unknown): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    url.username = '';
    url.password = '';
    url.hash = '';
    url.search = '';
    const path = url.pathname.replace(/\.git$/i, '').replace(/\/+$/, '');
    return `${url.protocol}//${url.host}${path}`;
  } catch {
    return value.replace(/\/\/[^/@\s]+@/, '//');
  }
}

export function ownerLookupId(row: { user_id?: unknown; tenant_id?: unknown }): string {
  const userId = String(row.user_id || '').trim();
  if (userId) return userId;
  const tenantId = String(row.tenant_id || '').trim();
  return isUuid(tenantId) ? tenantId : '';
}

export function storedHostnameNote(domainPublished: boolean, hostname: string | null): string {
  if (domainPublished && hostname) {
    return `Stored hostname ${hostname}. Delivery is not verified from this desk.`;
  }
  return 'No hostname is stored. This desk does not invent a preview URL.';
}

export function previewHrefForProject(project: {
  domainPublished: boolean;
  domainHref: string | null;
}): string | null {
  if (project.domainPublished && project.domainHref) return project.domainHref;
  return null;
}

export function staffPagesBackendCopy(probe: BuilderProbe): PagesBuilderCopy {
  const customer = backendCopy(probe);
  if (probe.configured && probe.reachable && probe.loopback) {
    return {
      ...customer,
      fleet: false,
      title: 'Loopback Pages builder answered',
      detail:
        'Staff inventory lists stored customer projects across accounts. A loopback builder URL is a local adapter, not a Cloudflare Pages fleet. This desk does not invent preview URLs or CDN deploys.',
    };
  }
  if (probe.configured && probe.reachable) {
    return {
      ...customer,
      fleet: false,
      title: 'Configured Pages builder answered',
      detail:
        'Inventory belongs to customer accounts. The builder health check succeeded. That does not prove a global Pages CDN is live, and this desk does not invent preview URLs or build logs.',
    };
  }
  if (probe.configured && !probe.reachable) {
    return {
      ...customer,
      fleet: false,
      title: 'Pages builder is configured but not reachable',
      detail:
        'Stored project rows can still be listed. Build and delivery stay unconfirmed until the builder health endpoint answers. A stored hostname is not a published site.',
    };
  }
  return {
    ...customer,
    fleet: false,
    title: 'Pages builder is not attached',
    detail:
      'Recorded projects are inventory only. The default localhost builder address is not treated as a fleet. Until a builder URL is set and answers, recorded projects are not deployed and no preview URL is issued.',
  };
}

export function pagesInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No Pages projects',
    hint: 'Empty is correct — nothing is simulated.',
  };
}

export function mapAdminPagesProject(
  row: ProjectRow,
  probe: BuilderProbe,
  ownerEmail: string,
): AdminPagesProject {
  const status = projectStatus(row.status);
  const domain = storedDomain(row.domain);
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    gitRepo: staffGitRemote(row.git_repo),
    branch: String(row.branch || 'main'),
    buildCommand: row.build_command ? String(row.build_command) : null,
    outputDir: row.output_dir ? String(row.output_dir) : null,
    domain: domain.hostname,
    domainHref: domain.href,
    domainPublished: domain.published,
    hostnameNote: storedHostnameNote(domain.published, domain.hostname),
    status,
    inventoryStatusLabel: inventoryStatusLabel(status, domain),
    runtimeStatusLabel: runtimeStatusLabel(probe, status),
    createdAt: row.created_at ? String(row.created_at) : '',
    lastDeployAt: row.last_deploy_at ? String(row.last_deploy_at) : null,
    userId: String(row.user_id || ''),
    tenantId: String(row.tenant_id || ''),
    ownerEmail: ownerEmail || '',
    previewUrl: null,
  };
}

export function mapAdminPagesDeployment(row: DeploymentRow, probe: BuilderProbe): AdminPagesDeployment {
  const status = deploymentStatus(row.status);
  return {
    id: String(row.id || ''),
    projectId: String(row.project_id || ''),
    commitHash: row.commit_sha ? String(row.commit_sha) : null,
    status,
    statusLabel: deploymentStatusLabel(status, probe),
    createdAt: row.created_at ? String(row.created_at) : '',
    completedAt: row.completed_at ? String(row.completed_at) : null,
  };
}

export function projectMatchesQuery(project: AdminPagesProject, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    project.name,
    project.id,
    project.tenantId,
    project.userId,
    project.ownerEmail,
    project.gitRepo,
    project.branch,
    project.status,
    project.domain || '',
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizePagesProjects(projects: AdminPagesProject[]) {
  return {
    projects: projects.length,
    withStoredHostname: projects.filter((item) => item.domainPublished).length,
    liveMarked: projects.filter((item) => item.status === 'live').length,
    errorMarked: projects.filter((item) => item.status === 'error').length,
  };
}

export function staffPagesDetailCopy(deploymentCount: number, logCount: number) {
  return {
    deployments: deploymentsCopy(deploymentCount),
    logs: logsCopy(logCount > 0),
    meters: meterCopy(),
  };
}

export function storedLogsForStaff(raw: unknown): string[] {
  return splitStoredLogs(raw);
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}
