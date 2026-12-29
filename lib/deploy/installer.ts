/**
 * Builds the shell programs that install and manage one-click apps on a
 * customer's server. Every interpolated value is validated before use.
 */

import type { CatalogApp } from '@/lib/deploy/app-catalog';

export const APPS_ROOT = '/opt/vaulthost/apps';
export const JOB_MARKER = 'VH_JOB_STARTED';

export type InstallOptions = {
  port: number;
  expose: boolean;
  domain: string;
  host: string;
};

export type AppAction = 'start' | 'stop' | 'restart' | 'update' | 'remove' | 'logs' | 'status' | 'secrets';

const ID_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function parseInstallOptions(
  app: CatalogApp,
  input: { port?: unknown; expose?: unknown; domain?: unknown },
  host: string,
): { ok: true; options: InstallOptions } | { ok: false; error: string } {
  let port = app.hostPort;
  if (!app.native && input.port !== undefined && input.port !== null && input.port !== '') {
    port = Number(input.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return { ok: false, error: 'Port must be between 1 and 65535.' };
    if (port === 22) return { ok: false, error: 'Port 22 is reserved for SSH.' };
  }
  const domain = String(input.domain ?? '').trim().toLowerCase().replace(/\.$/, '');
  if (domain) {
    if (app.native) return { ok: false, error: 'A domain can only be attached to container apps.' };
    if (!DOMAIN_RE.test(domain)) return { ok: false, error: 'Enter a domain such as app.example.com.' };
  }
  const expose = typeof input.expose === 'boolean' ? input.expose : !app.privateByDefault;
  const safeHost = /^[a-zA-Z0-9.:-]+$/.test(host) ? host : 'localhost';
  return { ok: true, options: { port, expose, domain, host: safeHost } };
}

export function appUrl(options: InstallOptions): string {
  if (options.domain) return `https://${options.domain}`;
  const host = options.expose ? options.host : '127.0.0.1';
  return options.port === 80 ? `http://${host}` : `http://${host}:${options.port}`;
}

function q(value: string): string {
  return JSON.stringify(value);
}

function envBlock(env: Record<string, string | undefined>, indent: string): string[] {
  const keys = Object.keys(env).filter((key) => env[key] !== undefined);
  if (!keys.length) return [];
  return [`${indent}environment:`, ...keys.map((key) => `${indent}  ${key}: ${q(env[key] ?? '')}`)];
}

export function secretNames(app: CatalogApp): string[] {
  return [...(app.database ? ['DB_SECRET', 'DB_ROOT_SECRET'] : []), ...(app.secrets || [])];
}

export function composeFile(app: CatalogApp, options: InstallOptions): string {
  const bind = options.expose && !options.domain ? '0.0.0.0' : '127.0.0.1';
  const env: Record<string, string> = { ...(app.env || {}), ...(app.dbEnv || {}) };
  for (const name of app.secrets || []) env[name] = `\${${name}}`;
  const named: string[] = [];
  const mounts = (app.volumes || []).map((path, index) => {
    if (path.endsWith('.sock')) return `${path}:${path}${app.id === 'portainer' ? '' : ':ro'}`;
    const name = `data${index}`;
    named.push(name);
    return `${name}:${path}`;
  });
  const lines = ['services:', '  app:', `    image: ${q(app.image)}`, '    restart: unless-stopped', '    ports:', `      - ${q(`${bind}:${options.port}:${app.containerPort}`)}`];
  lines.push(...envBlock(env, '    '));
  if (app.command?.length) lines.push(`    command: ${JSON.stringify(app.command)}`);
  if (mounts.length) lines.push('    volumes:', ...mounts.map((m) => `      - ${q(m)}`));
  lines.push('    extra_hosts:', '      - "host.docker.internal:host-gateway"');
  if (app.database) {
    lines.push('    depends_on:', '      db:', '        condition: service_healthy');
    const db =
      app.database === 'postgres'
        ? {
            image: 'postgres:17-alpine',
            path: '/var/lib/postgresql/data',
            env: { POSTGRES_USER: 'app', POSTGRES_DB: 'app', POSTGRES_PASSWORD: '${DB_SECRET}' },
            test: ['CMD-SHELL', 'pg_isready -U app -d app'],
          }
        : app.database === 'mysql'
          ? {
              image: 'mysql:8.4',
              path: '/var/lib/mysql',
              env: { MYSQL_USER: 'app', MYSQL_DATABASE: 'app', MYSQL_PASSWORD: '${DB_SECRET}', MYSQL_ROOT_PASSWORD: '${DB_ROOT_SECRET}' },
              test: ['CMD', 'mysqladmin', 'ping', '-h', '127.0.0.1'],
            }
          : {
              image: 'mariadb:11.4',
              path: '/var/lib/mysql',
              env: { MARIADB_USER: 'app', MARIADB_DATABASE: 'app', MARIADB_PASSWORD: '${DB_SECRET}', MARIADB_ROOT_PASSWORD: '${DB_ROOT_SECRET}' },
              test: ['CMD', 'healthcheck.sh', '--connect', '--innodb_initialized'],
            };
    named.push('dbdata');
    lines.push(
      '  db:',
      `    image: ${q(db.image)}`,
      '    restart: unless-stopped',
      ...envBlock(db.env, '    '),
      '    volumes:',
      `      - ${q(`dbdata:${db.path}`)}`,
      '    healthcheck:',
      `      test: ${JSON.stringify(db.test)}`,
      '      interval: 5s',
      '      timeout: 5s',
      '      retries: 30',
    );
  }
  if (named.length) lines.push('volumes:', ...named.map((name) => `  ${name}:`));
  return `${lines.join('\n')}\n`;
}

const DOCKER_SETUP = `
if ! command -v curl >/dev/null 2>&1; then
  if command -v apt-get >/dev/null 2>&1; then DEBIAN_FRONTEND=noninteractive apt-get update -y && DEBIAN_FRONTEND=noninteractive apt-get install -y curl ca-certificates
  elif command -v dnf >/dev/null 2>&1; then dnf install -y curl; fi
fi
if ! command -v docker >/dev/null 2>&1; then
  echo "==> Installing Docker Engine"
  curl -fsSL https://get.docker.com -o /tmp/vh-get-docker.sh
  sh /tmp/vh-get-docker.sh
  rm -f /tmp/vh-get-docker.sh
fi
systemctl enable --now docker >/dev/null 2>&1 || true
if ! docker compose version >/dev/null 2>&1; then
  echo "==> Installing Docker Compose"
  mkdir -p /usr/local/lib/docker/cli-plugins
  curl -fsSL "https://github.com/docker/compose/releases/download/v2.40.3/docker-compose-linux-$(uname -m)" -o /usr/local/lib/docker/cli-plugins/docker-compose
  chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
  docker compose version >/dev/null 2>&1 || { echo "Docker Compose plugin is missing"; exit 1; }
fi
`;

function b64(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64');
}

function nativeScript(kind: NonNullable<CatalogApp['native']>): string {
  if (kind === 'docker') return DOCKER_SETUP;
  const apt = `command -v apt-get >/dev/null 2>&1 || { echo "This stack needs Ubuntu or Debian"; exit 1; }
export DEBIAN_FRONTEND=noninteractive
apt-get update -y`;
  if (kind === 'node') {
    return `${apt}
apt-get install -y ca-certificates curl gnupg nginx
if ! node -v 2>/dev/null | grep -q '^v2[2-9]'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/vh-node.sh
  bash /tmp/vh-node.sh
  rm -f /tmp/vh-node.sh
  apt-get install -y nodejs
fi
npm install -g pm2
systemctl enable --now nginx
node -v && pm2 -v`;
  }
  return `${apt}
apt-get install -y nginx mariadb-server php-fpm php-mysql php-curl php-xml php-mbstring php-zip
SOCK=$(ls /run/php/php*-fpm.sock 2>/dev/null | head -n1 || true)
if [ -z "$SOCK" ]; then systemctl enable --now "$(ls /lib/systemd/system | grep -m1 'php.*-fpm.service')"; SOCK=$(ls /run/php/php*-fpm.sock | head -n1); fi
mkdir -p /var/www/html
[ -f /var/www/html/index.php ] || echo '<?php echo "LEMP is running on PHP " . PHP_VERSION;' > /var/www/html/index.php
cat > /etc/nginx/sites-available/default <<EOF
server {
  listen 80 default_server;
  listen [::]:80 default_server;
  root /var/www/html;
  index index.php index.html;
  server_name _;
  location / { try_files \\$uri \\$uri/ =404; }
  location ~ \\\\.php\\$ {
    include snippets/fastcgi-php.conf;
    fastcgi_pass unix:$SOCK;
  }
}
EOF
nginx -t
systemctl enable --now mariadb
systemctl enable nginx
systemctl restart nginx`;
}

function proxyScript(app: CatalogApp, options: InstallOptions): string {
  if (!options.domain) return '';
  return `
echo "==> Attaching ${options.domain}"
PROXY=${APPS_ROOT}/_proxy
mkdir -p $PROXY/sites
echo '${b64(`${options.domain} {\n  reverse_proxy 127.0.0.1:${options.port}\n}\n`)}' | base64 -d > $PROXY/sites/${app.id}.caddy
echo 'import /etc/caddy/sites/*.caddy' > $PROXY/Caddyfile
if docker ps -a --format '{{.Names}}' | grep -qx vh-proxy; then
  docker start vh-proxy >/dev/null
  sleep 2
  docker exec vh-proxy caddy reload --config /etc/caddy/Caddyfile
else
  docker run -d --name vh-proxy --restart unless-stopped --network host \\
    -v $PROXY:/etc/caddy -v vh-proxy-data:/data -v vh-proxy-config:/config caddy:2.10-alpine
fi
`;
}

export function installScript(app: CatalogApp, options: InstallOptions): string {
  const dir = `${APPS_ROOT}/${app.id}`;
  const head = `#!/bin/bash
set -euo pipefail
echo "==> Installing ${app.name}"
mkdir -p ${dir}
cd ${dir}
`;
  if (app.native) return `${head}${nativeScript(app.native)}\necho "==> Done"\n`;
  const secrets = secretNames(app)
    .map((name) => `grep -q '^${name}=' .env || echo "${name}=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \\n')" >> .env`)
    .join('\n');
  const url = appUrl(options);
  const host = options.domain || (options.expose ? options.host : '127.0.0.1');
  return `${head}${DOCKER_SETUP}
if ! docker compose -p vh-${app.id} ps -q 2>/dev/null | grep -q .; then
  if (ss -ltn 2>/dev/null || netstat -ltn 2>/dev/null) | awk '{print $4}' | grep -Eq '[:.]${options.port}$'; then
    echo "Port ${options.port} is already in use on this server. Choose another port."
    exit 1
  fi
fi
touch .env
chmod 600 .env
${secrets}
sed -i '/^APP_URL=/d;/^APP_HOST=/d' .env
echo "APP_URL=${url}" >> .env
echo "APP_HOST=${host}" >> .env
echo '${b64(composeFile(app, options))}' | base64 -d > compose.yml
echo "==> Pulling images"
docker compose -p vh-${app.id} pull
echo "==> Starting containers"
docker compose -p vh-${app.id} up -d --remove-orphans
sleep 8
RUNNING=$(docker compose -p vh-${app.id} ps --status running -q | wc -l)
if [ "$RUNNING" -lt ${app.database ? 2 : 1} ]; then
  docker compose -p vh-${app.id} logs --tail 60
  echo "The app did not stay running."
  exit 1
fi
${proxyScript(app, options)}echo "==> Done"
`;
}

/** Wrap a root script so it runs for root or a sudo-capable login. */
export function asRoot(script: string): string {
  return `S=$(mktemp); echo '${b64(script)}' | base64 -d > "$S"; if [ "$(id -u)" = 0 ]; then bash "$S"; C=$?; elif sudo -n true 2>/dev/null; then sudo -n bash "$S"; C=$?; else echo "This login needs root or passwordless sudo."; C=126; fi; rm -f "$S"; exit $C`;
}

export function launchJobCommand(app: CatalogApp, options: InstallOptions): string {
  const dir = `${APPS_ROOT}/${app.id}`;
  return asRoot(`set -e
mkdir -p ${dir}
cd ${dir}
if [ -f job.pid ] && [ ! -f job.code ] && kill -0 "$(cat job.pid)" 2>/dev/null; then echo "An install is already running."; exit 1; fi
rm -f job.code job.log
echo '${b64(installScript(app, options))}' | base64 -d > install.sh
chmod 700 install.sh
D=""; command -v setsid >/dev/null 2>&1 && D=setsid
nohup $D bash -c 'bash install.sh > job.log 2>&1; echo $? > job.code' >/dev/null 2>&1 < /dev/null &
echo $! > job.pid
echo ${JOB_MARKER}
`);
}

export function actionCommand(app: CatalogApp, action: AppAction): string {
  if (!ID_RE.test(app.id)) throw new Error('Invalid app id');
  const dir = `${APPS_ROOT}/${app.id}`;
  const compose = `docker compose -p vh-${app.id}`;
  const open = `cd ${dir} 2>/dev/null || { echo "VH_MISSING"; exit 3; }\n`;
  if (action === 'status') {
    return asRoot(`${open}if [ -f job.code ]; then echo "VH_CODE=$(cat job.code)"; elif [ -f job.pid ] && kill -0 "$(cat job.pid)" 2>/dev/null; then echo "VH_RUNNING"; else echo "VH_CODE=1"; fi
${app.native ? '' : `if [ -f compose.yml ] && [ -f job.code ]; then echo "VH_UP=$(${compose} ps --status running -q 2>/dev/null | wc -l)"; fi`}
echo "VH_LOG"
tail -c 6000 job.log 2>/dev/null || true
`);
  }
  if (action === 'logs') {
    return asRoot(app.native ? `${open}tail -c 8000 job.log 2>/dev/null || true\n` : `${open}${compose} logs --no-color --tail 150 2>&1 | tail -c 8000\n`);
  }
  if (action === 'secrets') {
    return asRoot(`${open}grep -v -E '^(APP_URL|APP_HOST)=' .env 2>/dev/null || true\n`);
  }
  if (app.native) {
    if (action === 'remove') return asRoot(`rm -rf ${dir}\necho removed\n`);
    throw new Error('Unsupported action');
  }
  const body: Record<Exclude<AppAction, 'status' | 'logs' | 'secrets'>, string> = {
    start: `${compose} up -d`,
    stop: `${compose} stop`,
    restart: `${compose} restart`,
    update: `${compose} pull && ${compose} up -d --remove-orphans`,
    remove: `if [ -f compose.yml ]; then ${compose} down -v --remove-orphans; fi
if [ -f ${APPS_ROOT}/_proxy/sites/${app.id}.caddy ]; then rm -f ${APPS_ROOT}/_proxy/sites/${app.id}.caddy; docker exec vh-proxy caddy reload --config /etc/caddy/Caddyfile || true; fi
cd / && rm -rf ${dir}`,
  };
  return asRoot(`${open}set -e\n${body[action]}\n`);
}

export function parseStatus(stdout: string): { state: 'installing' | 'installed' | 'failed' | 'stopped' | 'missing'; code: number | null; log: string } {
  if (stdout.includes('VH_MISSING')) return { state: 'missing', code: null, log: '' };
  const [head, ...rest] = stdout.split('VH_LOG\n');
  const log = rest.join('VH_LOG\n').trim();
  if (head.includes('VH_RUNNING')) return { state: 'installing', code: null, log };
  const code = Number(/VH_CODE=(\d+)/.exec(head)?.[1] ?? 1);
  if (code !== 0) return { state: 'failed', code, log };
  const up = /VH_UP=(\d+)/.exec(head)?.[1];
  return { state: up === '0' ? 'stopped' : 'installed', code, log };
}
