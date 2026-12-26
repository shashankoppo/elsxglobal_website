/**
 * Allowlisted Proxmox helper-script catalog.
 * Commands run only on the hypervisor, never from a customer-supplied URL.
 */

import catalog from './proxmox-helper-catalog.json';

export interface HelperApp {
  id: string;
  name: string;
  summary: string;
}

const HELPER_APPS = catalog as HelperApp[];
const HELPER_IDS = new Set(HELPER_APPS.map((app) => app.id));
const SLUG_RE = /^[a-z0-9][a-z0-9.-]{0,80}$/;

export const HELPER_SCRIPT_BASE =
  'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct';

export function listHelperApps(): HelperApp[] {
  return HELPER_APPS;
}

export function helperApp(id: string): HelperApp | undefined {
  if (!SLUG_RE.test(id) || !HELPER_IDS.has(id)) return undefined;
  return HELPER_APPS.find((app) => app.id === id);
}

export function helperSlugFromAppId(id: string | null | undefined): string {
  const raw = String(id || '').trim();
  return raw.startsWith('helper:') ? raw.slice('helper:'.length) : raw;
}

export function isHelperApp(id: string | null | undefined): boolean {
  const slug = helperSlugFromAppId(id);
  return Boolean(slug && helperApp(slug));
}

function safeHostLabel(value: string): string {
  const cleaned = value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32);
  return cleaned || 'vh-app';
}

export function buildHelperInstallCommand(input: {
  slug: string;
  hostname: string;
  cpu: number;
  ramMb: number;
  diskGb: number;
}): string {
  const app = helperApp(input.slug);
  if (!app) {
    throw new Error('Unknown helper app');
  }
  const cpu = Math.max(1, Math.min(32, Math.round(input.cpu) || 1));
  const ramMb = Math.max(512, Math.min(65536, Math.round(input.ramMb) || 1024));
  const diskGb = Math.max(4, Math.min(500, Math.round(input.diskGb) || 8));
  const hostname = safeHostLabel(input.hostname);
  const storage = (process.env.PROXMOX_CT_STORAGE || 'local-lvm').replace(/[^a-zA-Z0-9._-]/g, '');
  const templates = (process.env.PROXMOX_TEMPLATE_STORAGE || 'local').replace(/[^a-zA-Z0-9._-]/g, '');
  const bridge = (process.env.PROXMOX_BRIDGE || 'vmbr0').replace(/[^a-zA-Z0-9._-]/g, '');
  const scriptUrl = `${HELPER_SCRIPT_BASE}/${app.id}.sh`;
  return [
    'mode=generated',
    'var_unattended=yes',
    'PHS_SILENT=1',
    'var_os=debian',
    `var_hostname=${hostname}`,
    `var_cpu=${cpu}`,
    `var_ram=${ramMb}`,
    `var_disk=${diskGb}`,
    `var_container_storage=${storage}`,
    `var_template_storage=${templates}`,
    `var_brg=${bridge}`,
    'var_net=dhcp',
    `bash -c "$(curl -fsSL ${scriptUrl})"`,
  ].join(' ');
}

export function helperSshTarget(config: Record<string, unknown> = {}): {
  host: string;
  port: number;
  username: string;
  password: string;
} | null {
  const envHost = (process.env.PROXMOX_SSH_HOST || '').trim();
  const settingsHost = String(config.proxmox_ssh_host || '').trim();
  const urlHost = String(config.proxmox_url || process.env.PROXMOX_URL || '')
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .trim();
  const host = envHost || settingsHost || urlHost;
  const password = String(
    process.env.PROXMOX_SSH_PASSWORD || config.proxmox_ssh_password || '',
  ).trim();
  const username = String(
    process.env.PROXMOX_SSH_USER || config.proxmox_ssh_user || 'root',
  ).trim() || 'root';
  const port = Number(process.env.PROXMOX_SSH_PORT || config.proxmox_ssh_port || 22) || 22;
  if (!host || !password || /[\s/@\\]/.test(host)) return null;
  return { host, port, username, password };
}
