/**
 * One-click app catalog.
 * Guest stacks run over SSH on a delivered server.
 * Helper-script apps create a container on the Proxmox host when selected.
 */

import { helperApp, listHelperApps } from '@/lib/deploy/proxmox-helper';

export interface OneClickApp {
  id: string;
  name: string;
  summary: string;
  command: string;
  kind: 'guest' | 'helper';
}

export const GUEST_ONE_CLICK_APPS: OneClickApp[] = [
  {
    id: 'wordpress',
    name: 'WordPress',
    summary: 'Nginx, PHP, and MariaDB with a WordPress download in /var/www/html.',
    command: 'apt-get update && apt-get install -y nginx mariadb-server php-fpm php-mysql unzip curl && curl -fsSL https://wordpress.org/latest.tar.gz | tar -xz -C /var/www && mv /var/www/wordpress /var/www/html',
    kind: 'guest',
  },
  {
    id: 'next',
    name: 'Node + Nginx',
    summary: 'Node.js 20, PM2, and Nginx. You still deploy your own repository.',
    command: 'curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt-get install -y nodejs nginx && npm i -g pm2',
    kind: 'guest',
  },
  {
    id: 'docker',
    name: 'Docker Compose',
    summary: 'Docker Engine and the Compose plugin, so a compose file can be started on the server.',
    command: 'curl -fsSL https://get.docker.com | sh && apt-get install -y docker-compose-plugin',
    kind: 'guest',
  },
  {
    id: 'lemp',
    name: 'LEMP',
    summary: 'Nginx, MariaDB, and PHP-FPM. No application files are copied.',
    command: 'apt-get update && apt-get install -y nginx mariadb-server php-fpm php-mysql',
    kind: 'guest',
  },
];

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

export function publicOneClickApps(): Array<Pick<OneClickApp, 'id' | 'name' | 'summary' | 'kind'>> {
  return ONE_CLICK_APPS.map(({ id, name, summary, kind }) => ({ id, name, summary, kind }));
}
