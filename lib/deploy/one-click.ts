/**
 * One-click app catalog.
 * Guest apps install over SSH on a delivered server.
 * Helper-script ids stay resolvable for orders placed before the guest catalog.
 */

import { APP_CATALOG, catalogApp, type AppCategory } from '@/lib/deploy/app-catalog';
import { helperApp, listHelperApps } from '@/lib/deploy/proxmox-helper';

export interface OneClickApp {
  id: string;
  name: string;
  summary: string;
  command: string;
  kind: 'guest' | 'helper';
}

export type PublicOneClickApp = {
  id: string;
  name: string;
  summary: string;
  kind: 'guest';
  category: AppCategory;
  image: string;
  hostPort: number;
  minRamMb: number;
  privateByDefault: boolean;
  native: boolean;
  popular: boolean;
  login: string;
  docs: string;
  database: string | null;
};

export const GUEST_ONE_CLICK_APPS: OneClickApp[] = APP_CATALOG.map((app) => ({
  id: app.id,
  name: app.name,
  summary: app.summary,
  command: app.native ? `install ${app.native} on the host` : `docker compose up -d ${app.image}`,
  kind: 'guest',
}));

export const ONE_CLICK_APPS: OneClickApp[] = [
  ...GUEST_ONE_CLICK_APPS,
  ...listHelperApps().map((app) => ({
    id: `helper:${app.id}`,
    name: app.name,
    summary: app.summary,
    command: '',
    kind: 'helper' as const,
  })),
];

export function oneClickApp(id: string): OneClickApp | undefined {
  const guest = GUEST_ONE_CLICK_APPS.find((app) => app.id === id);
  if (guest) return guest;
  const slug = id.startsWith('helper:') ? id.slice('helper:'.length) : id;
  const helper = helperApp(slug);
  if (!helper) return undefined;
  return {
    id: `helper:${helper.id}`,
    name: helper.name,
    summary: helper.summary,
    command: '',
    kind: 'helper',
  };
}

/** Only explicit helper ids may create a hypervisor container. */
export function checkoutHelperSlug(id: string | null | undefined): string {
  const raw = String(id || '').trim();
  if (!raw || catalogApp(raw)) return '';
  const slug = raw.startsWith('helper:') ? raw.slice('helper:'.length) : raw;
  return helperApp(slug) ? slug : '';
}

export function publicOneClickApps(): PublicOneClickApp[] {
  return APP_CATALOG.map((app) => ({
    id: app.id,
    name: app.name,
    summary: app.summary,
    kind: 'guest',
    category: app.category,
    image: app.image,
    hostPort: app.hostPort,
    minRamMb: app.minRamMb,
    privateByDefault: Boolean(app.privateByDefault),
    native: Boolean(app.native),
    popular: Boolean(app.popular),
    login: app.login || '',
    docs: app.docs,
    database: app.database || null,
  }));
}
