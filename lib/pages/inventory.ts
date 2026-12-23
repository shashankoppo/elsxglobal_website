import { CONTACT } from '@/lib/contact';

export const MIN_PROJECT_NAME = 2;
export const MAX_PROJECT_NAME = 63;
export const MAX_BRANCH = 120;
export const MAX_BUILD_COMMAND = 200;
export const MAX_OUTPUT_DIR = 120;
export const MAX_DOMAIN = 253;
export const MAX_DEPLOYMENTS = 40;
export const MAX_LOG_LINES = 80;
export const PAGES_PORTAL_PATH = '/portal/cloud/pages';
export const PAGES_DOCS_PATH = '/vaulthost/pages';

export const PROJECT_STATUSES = ['idle', 'building', 'deploying', 'live', 'error'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const DEPLOYMENT_STATUSES = ['queued', 'building', 'success', 'failed'] as const;
export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];

const NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BRANCH_RE = /^[A-Za-z0-9._/-]+$/;
const OUTPUT_DIR_RE = /^[A-Za-z0-9._/-]+$/;
const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export type PagesBuilderCopy = {
  configured: boolean;
  reachable: boolean;
  loopback: boolean;
  fleet: false;
  title: string;
  detail: string;
};

export type BuilderProbe = {
  configured: boolean;
  reachable: boolean;
  loopback: boolean;
};

export type StoredDomain = {
  published: boolean;
  hostname: string | null;
  href: string | null;
};

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0';
}

export function isLoopbackBuilderUrl(url: string): boolean {
  try {
    return isLoopbackHost(new URL(url).hostname);
  } catch {
    return /localhost|127\.0\.0\.1|\[::1\]/i.test(url);
  }
}

export function sanitizeProjectName(raw: unknown): string | null {
  const input = String(raw || '').trim();
  if (!input || input.includes('..') || /[\\/]/.test(input)) return null;
  const name = input
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (name.length < MIN_PROJECT_NAME || name.length > MAX_PROJECT_NAME) return null;
  if (!NAME_RE.test(name)) return null;
  return name;
}

export function nameFromGitRepo(repo: string): string | null {
  const leaf = repo.split('/').filter(Boolean).pop() || '';
  return sanitizeProjectName(leaf.replace(/\.git$/i, ''));
}

export function sanitizeGitRepo(raw: unknown): string | null {
  let value = String(raw || '').trim();
  if (!value) return null;
  if (!/^https:\/\//i.test(value) && /^(github\.com|gitlab\.com|bitbucket\.org)\//i.test(value)) {
    value = `https://${value}`;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (!host || isLoopbackHost(host)) return null;
    const parts = url.pathname.replace(/\.git$/i, '').split('/').filter(Boolean);
    if (parts.length < 2) return null;
    if (parts.some((part) => part === '.' || part === '..' || /[^A-Za-z0-9._-]/.test(part))) return null;
    return `https://${host}/${parts[0]}/${parts[1]}`;
  } catch {
    return null;
  }
}

export function sanitizeBranch(raw: unknown): string | null {
  const value = String(raw ?? 'main').trim() || 'main';
  if (value.length > MAX_BRANCH) return null;
  if (value.includes('..') || value.startsWith('/') || value.endsWith('/')) return null;
  if (!BRANCH_RE.test(value)) return null;
  return value;
}

export function sanitizeBuildCommand(raw: unknown): string | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') return 'npm run build';
  const value = String(raw).trim();
  if (value.length > MAX_BUILD_COMMAND) return null;
  if (/[\0\r\n]/.test(value)) return null;
  return value;
}

export function sanitizeOutputDir(raw: unknown): string | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') return '.next';
  const value = String(raw).trim().replace(/\\/g, '/');
  if (value.length > MAX_OUTPUT_DIR) return null;
  if (value.includes('..') || value.startsWith('/') || value.includes('://')) return null;
  if (!OUTPUT_DIR_RE.test(value)) return null;
  return value;
}

export function sanitizeDomain(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  let value = String(raw).trim().toLowerCase();
  value = value.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!value || value.length > MAX_DOMAIN) return undefined;
  if (value.includes('/') || value.includes(':') || value.includes(' ') || value.includes('..')) return undefined;
  if (!DOMAIN_RE.test(value)) return undefined;
  return value;
}

export function storedDomain(raw: unknown): StoredDomain {
  const hostname = sanitizeDomain(raw);
  if (!hostname) return { published: false, hostname: null, href: null };
  return { published: true, hostname, href: `https://${hostname}` };
}

export function projectStatus(raw: unknown): ProjectStatus {
  const value = String(raw || 'idle').trim().toLowerCase();
  if (value === 'building' || value === 'deploying' || value === 'live' || value === 'error') return value;
  return 'idle';
}

export function deploymentStatus(raw: unknown): DeploymentStatus {
  const value = String(raw || 'queued').trim().toLowerCase();
  if (value === 'building' || value === 'success' || value === 'failed') return value;
  if (value === 'running' || value === 'in_progress') return 'building';
  return 'queued';
}

export function inventoryStatusLabel(status: ProjectStatus, domain: StoredDomain): string {
  if (status === 'error') return 'Error recorded in inventory';
  if (status === 'live' && domain.published) return 'Marked live; hostname is stored, delivery is not verified';
  if (status === 'live') return 'Marked live; no hostname stored';
  if (status === 'building' || status === 'deploying') return 'Build marked in inventory';
  return 'Recorded in inventory';
}

export function runtimeStatusLabel(probe: BuilderProbe, status: ProjectStatus): string {
  if (status === 'error') return 'Last recorded state is error';
  if (!probe.configured) return 'Builder unavailable';
  if (!probe.reachable) return 'Configured builder did not answer';
  if (probe.loopback) return 'Loopback builder answered';
  return 'Builder adapter answered; CDN fleet not verified';
}

export function deploymentStatusLabel(status: DeploymentStatus, probe: BuilderProbe): string {
  if (status === 'success') {
    return probe.configured
      ? 'Marked success in stored records'
      : 'Marked success; builder is not attached';
  }
  if (status === 'failed') return 'Marked failed in stored records';
  if (status === 'building') {
    return probe.configured ? 'Marked building in stored records' : 'Marked building; no builder is attached';
  }
  return probe.configured ? 'Request recorded' : 'Request recorded; no builder is attached';
}

export function builderBaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  const raw = String(env.COOLIFY_BASE_URL || env.PAGES_BUILDER_URL || '').trim().replace(/\/+$/, '');
  return raw || null;
}

export function backendCopy(probe: BuilderProbe): PagesBuilderCopy {
  if (probe.configured && probe.reachable && probe.loopback) {
    return {
      configured: true,
      reachable: true,
      loopback: true,
      fleet: false,
      title: 'Loopback Pages builder answered',
      detail:
        'Project names, git remotes, and stored hostnames belong to this signed-in account. A loopback builder URL is a local adapter, not a Cloudflare Pages fleet. Creating a project does not publish a preview URL or a global CDN deploy.',
    };
  }
  if (probe.configured && probe.reachable) {
    return {
      configured: true,
      reachable: true,
      loopback: false,
      fleet: false,
      title: 'Configured Pages builder answered',
      detail:
        'Inventory belongs to this signed-in account. The builder health check succeeded. That does not prove a global Pages CDN is live, and this desk does not invent preview URLs or build logs.',
    };
  }
  if (probe.configured && !probe.reachable) {
    return {
      configured: true,
      reachable: false,
      loopback: probe.loopback,
      fleet: false,
      title: 'Pages builder is configured but not reachable',
      detail:
        'Inventory can still be created. Build and delivery stay unconfirmed until the builder health endpoint answers. A stored hostname is not a published site.',
    };
  }
  return {
    configured: false,
    reachable: false,
    loopback: false,
    fleet: false,
    title: 'Pages builder is not attached',
    detail:
      'Creating a project stores inventory for this account. The default localhost builder address is not treated as a fleet. Until a builder URL is set and answers, recorded projects are not deployed and no preview URL is issued.',
  };
}

export function meterCopy() {
  return {
    deploymentsToday: null as number | null,
    avgBuildSeconds: null as number | null,
    bandwidthBytes: null as number | null,
    detail:
      'Deploy counts, build duration, bandwidth, and visitor analytics are not collected on this desk. Inventory writes are not usage meters.',
  };
}

export function deploymentsCopy(count: number) {
  if (count > 0) {
    return {
      collected: true,
      detail: 'These rows came from stored deployment records for this account. They are not a live global build stream.',
    };
  }
  return {
    collected: false,
    detail: 'No deployment rows are stored for this project. The desk does not invent builds, preview URLs, or timestamps.',
  };
}

export function logsCopy(collected: boolean) {
  if (collected) {
    return {
      collected: true,
      detail: 'These lines came from stored deployment records. They are not a live build tail.',
    };
  }
  return {
    collected: false,
    detail: 'No build log is stored for this project. A builder is not publishing logs to this desk.',
  };
}

export function splitStoredLogs(raw: unknown): string[] {
  const text = String(raw || '').trim();
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0)
    .slice(0, MAX_LOG_LINES);
}

export function deployRequestNote(probe: BuilderProbe): string {
  if (probe.configured && probe.reachable && !probe.loopback) {
    return 'Deploy request recorded. This desk does not claim a finished production deploy from that request.';
  }
  if (probe.configured && probe.reachable && probe.loopback) {
    return 'Deploy request recorded against a loopback builder. That is not a global CDN publish.';
  }
  return 'Deploy request recorded. No builder is attached, so no build ran and no preview URL was issued.';
}

export function supportLine() {
  return `Desk: ${CONTACT.website.main}${PAGES_PORTAL_PATH}. Help: ${CONTACT.email.support}.`;
}

export async function probePagesBuilder(
  env: Record<string, string | undefined> = process.env,
): Promise<BuilderProbe> {
  const base = builderBaseUrl(env);
  if (!base) return { configured: false, reachable: false, loopback: false };
  const loopback = isLoopbackBuilderUrl(base);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`${base}/api/v1/healthcheck`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (res.ok) return { configured: true, reachable: true, loopback };
    const fallback = await fetch(`${base}/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    return { configured: true, reachable: fallback.ok, loopback };
  } catch {
    return { configured: true, reachable: false, loopback };
  } finally {
    clearTimeout(timer);
  }
}
