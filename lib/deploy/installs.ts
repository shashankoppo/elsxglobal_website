import { catalogApp } from '@/lib/deploy/app-catalog';

export type InstallState = 'installing' | 'installed' | 'stopped' | 'failed' | 'manual';

export type AppInstall = {
  appId: string;
  name: string;
  state: InstallState;
  port: number;
  expose: boolean;
  domain: string;
  url: string;
  requestedAt: string;
  updatedAt: string;
  exitCode: number | null;
};

const STATES = new Set<InstallState>(['installing', 'installed', 'stopped', 'failed', 'manual']);

export function readInstalls(specs: unknown): AppInstall[] {
  const root = specs && typeof specs === 'object' ? (specs as Record<string, unknown>) : {};
  const list = Array.isArray(root.one_click_apps) ? root.one_click_apps : [];
  const out: AppInstall[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    const app = catalogApp(String(row.appId || ''));
    if (!app) continue;
    const state = STATES.has(row.state as InstallState) ? (row.state as InstallState) : 'failed';
    out.push({
      appId: app.id,
      name: app.name,
      state,
      port: Number(row.port) || 0,
      expose: row.expose === true,
      domain: String(row.domain || ''),
      url: /^https?:\/\//.test(String(row.url || '')) ? String(row.url) : '',
      requestedAt: String(row.requestedAt || ''),
      updatedAt: String(row.updatedAt || ''),
      exitCode: typeof row.exitCode === 'number' ? row.exitCode : null,
    });
  }
  return out;
}

export function withInstall(installs: AppInstall[], next: AppInstall): AppInstall[] {
  return [next, ...installs.filter((row) => row.appId !== next.appId)].slice(0, 40);
}

export function requestedCheckoutApp(specs: unknown): string | null {
  const root = specs && typeof specs === 'object' ? (specs as Record<string, unknown>) : {};
  return catalogApp(String(root.one_click_app || ''))?.id || null;
}

export function serverRamMb(specs: unknown): number | null {
  const root = specs && typeof specs === 'object' ? (specs as Record<string, unknown>) : {};
  const gb = Number(root.ram_gb ?? root.ramGb ?? root.ram);
  if (Number.isFinite(gb) && gb > 0) return Math.round(gb * 1024);
  const mb = Number(root.ram_mb ?? root.memory);
  return Number.isFinite(mb) && mb > 0 ? Math.round(mb) : null;
}
