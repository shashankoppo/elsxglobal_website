/**
 * One-click application catalog. Each entry is a pinned container stack that
 * runs on the customer's own server. Secrets are generated on that server.
 */

export type AppCategory =
  | 'Websites'
  | 'Development'
  | 'Databases'
  | 'Automation'
  | 'Monitoring'
  | 'Productivity'
  | 'AI'
  | 'Networking'
  | 'Media'
  | 'Security';

export type CatalogApp = {
  id: string;
  name: string;
  category: AppCategory;
  summary: string;
  image: string;
  /** Port the app listens on inside the container. */
  containerPort: number;
  /** Default host port. */
  hostPort: number;
  minRamMb: number;
  /** Persistent data paths inside the container. */
  volumes?: string[];
  env?: Record<string, string>;
  /** Env vars filled with a random secret generated on the server. */
  secrets?: string[];
  command?: string[];
  database?: 'postgres' | 'mariadb' | 'mysql';
  dbEnv?: Record<string, string>;
  /** Database-style services bind to localhost unless the customer opts in. */
  privateByDefault?: boolean;
  login?: string;
  docs: string;
  native?: 'docker' | 'node' | 'lemp';
  popular?: boolean;
};

const pg = (map: Record<string, string>) => map;

export const APP_CATALOG: CatalogApp[] = [
  {
    id: 'wordpress', name: 'WordPress', category: 'Websites', popular: true,
    summary: 'WordPress with a private MariaDB database and persistent uploads.',
    image: 'wordpress:6.8-apache', containerPort: 80, hostPort: 8080, minRamMb: 1024,
    volumes: ['/var/www/html'], database: 'mariadb',
    dbEnv: { WORDPRESS_DB_HOST: 'db:3306', WORDPRESS_DB_USER: 'app', WORDPRESS_DB_PASSWORD: '${DB_SECRET}', WORDPRESS_DB_NAME: 'app' },
    login: 'Finish the WordPress setup wizard in the browser.', docs: 'https://wordpress.org/documentation/',
  },
  {
    id: 'next', name: 'Node.js + Nginx', category: 'Development',
    summary: 'Node.js 22 LTS, PM2, and Nginx installed on the host for your own repository.',
    image: '', containerPort: 80, hostPort: 80, minRamMb: 512, native: 'node',
    login: 'Deploy your repository and start it with pm2.', docs: 'https://nodejs.org/docs/latest-v22.x/api/',
  },
  {
    id: 'docker', name: 'Docker Engine', category: 'Development', popular: true,
    summary: 'Docker Engine and the Compose plugin, enabled at boot.',
    image: '', containerPort: 0, hostPort: 0, minRamMb: 512, native: 'docker',
    login: 'Run docker compose up -d from your project folder.', docs: 'https://docs.docker.com/engine/',
  },
  {
    id: 'lemp', name: 'LEMP stack', category: 'Development',
    summary: 'Nginx, MariaDB, and PHP-FPM wired together and serving /var/www/html.',
    image: '', containerPort: 80, hostPort: 80, minRamMb: 512, native: 'lemp',
    login: 'Upload PHP files to /var/www/html.', docs: 'https://nginx.org/en/docs/',
  },
  {
    id: 'ghost', name: 'Ghost', category: 'Websites',
    summary: 'Publishing platform for blogs and newsletters with MySQL.',
    image: 'ghost:5.130-alpine', containerPort: 2368, hostPort: 2368, minRamMb: 1024,
    volumes: ['/var/lib/ghost/content'], database: 'mysql',
    env: { url: '${APP_URL}' },
    dbEnv: { database__client: 'mysql', database__connection__host: 'db', database__connection__user: 'app', database__connection__password: '${DB_SECRET}', database__connection__database: 'app' },
    login: 'Open /ghost to create the owner account.', docs: 'https://ghost.org/docs/',
  },
  {
    id: 'drupal', name: 'Drupal', category: 'Websites',
    summary: 'Drupal CMS with a private PostgreSQL database.',
    image: 'drupal:11-apache', containerPort: 80, hostPort: 8081, minRamMb: 1024,
    volumes: ['/var/www/html/modules', '/var/www/html/themes', '/var/www/html/sites'], database: 'postgres',
    login: 'In the installer use database app, user app, host db, and the DB_SECRET value.', docs: 'https://www.drupal.org/docs',
  },
  {
    id: 'joomla', name: 'Joomla', category: 'Websites',
    summary: 'Joomla CMS with a private MariaDB database.',
    image: 'joomla:5-apache', containerPort: 80, hostPort: 8082, minRamMb: 1024,
    volumes: ['/var/www/html'], database: 'mariadb',
    dbEnv: { JOOMLA_DB_HOST: 'db', JOOMLA_DB_USER: 'app', JOOMLA_DB_PASSWORD: '${DB_SECRET}', JOOMLA_DB_NAME: 'app' },
    login: 'Finish the Joomla installer in the browser.', docs: 'https://docs.joomla.org/',
  },
  {
    id: 'nginx', name: 'Nginx', category: 'Websites',
    summary: 'Static web server with a persistent content folder.',
    image: 'nginx:1.28-alpine', containerPort: 80, hostPort: 8083, minRamMb: 256,
    volumes: ['/usr/share/nginx/html'], docs: 'https://nginx.org/en/docs/',
  },
  {
    id: 'directus', name: 'Directus', category: 'Websites',
    summary: 'Headless CMS and data platform on PostgreSQL.',
    image: 'directus/directus:11.9.0', containerPort: 8055, hostPort: 8055, minRamMb: 1024,
    volumes: ['/directus/uploads'], database: 'postgres',
    env: { ADMIN_EMAIL: 'admin@example.com', PUBLIC_URL: '${APP_URL}' }, secrets: ['SECRET', 'ADMIN_PASSWORD'],
    dbEnv: pg({ DB_CLIENT: 'pg', DB_HOST: 'db', DB_PORT: '5432', DB_DATABASE: 'app', DB_USER: 'app', DB_PASSWORD: '${DB_SECRET}' }),
    login: 'Sign in as admin@example.com with ADMIN_PASSWORD.', docs: 'https://directus.io/docs',
  },
  {
    id: 'gitea', name: 'Gitea', category: 'Development', popular: true,
    summary: 'Self-hosted Git service with pull requests, issues, and packages.',
    image: 'gitea/gitea:1.24', containerPort: 3000, hostPort: 3000, minRamMb: 512,
    volumes: ['/data'], env: { GITEA__server__ROOT_URL: '${APP_URL}/' },
    login: 'Finish the Gitea installer in the browser.', docs: 'https://docs.gitea.com/',
  },
  {
    id: 'code-server', name: 'code-server', category: 'Development',
    summary: 'VS Code in the browser, protected by a generated password.',
    image: 'codercom/code-server:4.101.2', containerPort: 8080, hostPort: 8443, minRamMb: 1024,
    volumes: ['/home/coder'], secrets: ['PASSWORD'],
    login: 'Sign in with the generated PASSWORD value.', docs: 'https://coder.com/docs/code-server',
  },
  {
    id: 'jenkins', name: 'Jenkins', category: 'Development',
    summary: 'CI/CD automation server with persistent job history.',
    image: 'jenkins/jenkins:lts-jdk21', containerPort: 8080, hostPort: 8090, minRamMb: 2048,
    volumes: ['/var/jenkins_home'],
    login: 'The initial admin password is printed in the app logs.', docs: 'https://www.jenkins.io/doc/',
  },
  {
    id: 'portainer', name: 'Portainer', category: 'Development',
    summary: 'Web console for managing containers on this server.',
    image: 'portainer/portainer-ce:2.31.3', containerPort: 9000, hostPort: 9000, minRamMb: 512,
    volumes: ['/data', '/var/run/docker.sock'],
    login: 'Create the admin user right after install.', docs: 'https://docs.portainer.io/',
  },
  {
    id: 'postgres', name: 'PostgreSQL 17', category: 'Databases', popular: true, privateByDefault: true,
    summary: 'PostgreSQL 17 with a generated password and persistent storage.',
    image: 'postgres:17-alpine', containerPort: 5432, hostPort: 5432, minRamMb: 512,
    volumes: ['/var/lib/postgresql/data'], env: { POSTGRES_USER: 'app', POSTGRES_DB: 'app' }, secrets: ['POSTGRES_PASSWORD'],
    login: 'User app, database app, password POSTGRES_PASSWORD.', docs: 'https://www.postgresql.org/docs/17/',
  },
  {
    id: 'mysql', name: 'MySQL 8.4', category: 'Databases', privateByDefault: true,
    summary: 'MySQL 8.4 LTS with generated root and app credentials.',
    image: 'mysql:8.4', containerPort: 3306, hostPort: 3306, minRamMb: 1024,
    volumes: ['/var/lib/mysql'], env: { MYSQL_USER: 'app', MYSQL_DATABASE: 'app' }, secrets: ['MYSQL_ROOT_PASSWORD', 'MYSQL_PASSWORD'],
    login: 'User app, database app, password MYSQL_PASSWORD.', docs: 'https://dev.mysql.com/doc/refman/8.4/en/',
  },
  {
    id: 'mariadb', name: 'MariaDB 11', category: 'Databases', privateByDefault: true,
    summary: 'MariaDB 11.4 LTS with generated credentials.',
    image: 'mariadb:11.4', containerPort: 3306, hostPort: 3307, minRamMb: 512,
    volumes: ['/var/lib/mysql'], env: { MARIADB_USER: 'app', MARIADB_DATABASE: 'app' }, secrets: ['MARIADB_ROOT_PASSWORD', 'MARIADB_PASSWORD'],
    login: 'User app, database app, password MARIADB_PASSWORD.', docs: 'https://mariadb.com/kb/en/documentation/',
  },
  {
    id: 'redis', name: 'Redis 7', category: 'Databases', privateByDefault: true,
    summary: 'Redis 7 with append-only persistence and a required password.',
    image: 'redis:7.4-alpine', containerPort: 6379, hostPort: 6379, minRamMb: 256,
    volumes: ['/data'], secrets: ['REDIS_PASSWORD'],
    command: ['redis-server', '--appendonly', 'yes', '--requirepass', '${REDIS_PASSWORD}'],
    login: 'Authenticate with REDIS_PASSWORD.', docs: 'https://redis.io/docs/latest/',
  },
  {
    id: 'mongodb', name: 'MongoDB 8', category: 'Databases', privateByDefault: true,
    summary: 'MongoDB 8 with a generated root user.',
    image: 'mongo:8.0', containerPort: 27017, hostPort: 27017, minRamMb: 1024,
    volumes: ['/data/db'], env: { MONGO_INITDB_ROOT_USERNAME: 'app' }, secrets: ['MONGO_INITDB_ROOT_PASSWORD'],
    login: 'User app, password MONGO_INITDB_ROOT_PASSWORD.', docs: 'https://www.mongodb.com/docs/manual/',
  },
  {
    id: 'qdrant', name: 'Qdrant', category: 'Databases', privateByDefault: true,
    summary: 'Vector database for search and retrieval workloads.',
    image: 'qdrant/qdrant:v1.14.1', containerPort: 6333, hostPort: 6333, minRamMb: 1024,
    volumes: ['/qdrant/storage'], secrets: ['QDRANT__SERVICE__API_KEY'],
    login: 'Send QDRANT__SERVICE__API_KEY in the api-key header.', docs: 'https://qdrant.tech/documentation/',
  },
  {
    id: 'meilisearch', name: 'Meilisearch', category: 'Databases', privateByDefault: true,
    summary: 'Fast full-text search engine with a master key.',
    image: 'getmeili/meilisearch:v1.15', containerPort: 7700, hostPort: 7700, minRamMb: 512,
    volumes: ['/meili_data'], env: { MEILI_ENV: 'production' }, secrets: ['MEILI_MASTER_KEY'],
    login: 'Use MEILI_MASTER_KEY as the bearer token.', docs: 'https://www.meilisearch.com/docs',
  },
  {
    id: 'adminer', name: 'Adminer', category: 'Databases', privateByDefault: true,
    summary: 'Lightweight web client for SQL databases.',
    image: 'adminer:5', containerPort: 8080, hostPort: 8084, minRamMb: 256,
    docs: 'https://www.adminer.org/',
  },
  {
    id: 'pgadmin', name: 'pgAdmin 4', category: 'Databases', privateByDefault: true,
    summary: 'Administration console for PostgreSQL.',
    image: 'dpage/pgadmin4:9.5', containerPort: 80, hostPort: 5050, minRamMb: 512,
    volumes: ['/var/lib/pgadmin'], env: { PGADMIN_DEFAULT_EMAIL: 'admin@example.com' }, secrets: ['PGADMIN_DEFAULT_PASSWORD'],
    login: 'Sign in as admin@example.com with PGADMIN_DEFAULT_PASSWORD.', docs: 'https://www.pgadmin.org/docs/',
  },
  {
    id: 'rabbitmq', name: 'RabbitMQ', category: 'Databases', privateByDefault: true,
    summary: 'Message broker with the management console.',
    image: 'rabbitmq:4.1-management-alpine', containerPort: 15672, hostPort: 15672, minRamMb: 512,
    volumes: ['/var/lib/rabbitmq'], env: { RABBITMQ_DEFAULT_USER: 'app' }, secrets: ['RABBITMQ_DEFAULT_PASS'],
    login: 'Sign in as app with RABBITMQ_DEFAULT_PASS.', docs: 'https://www.rabbitmq.com/docs',
  },
  {
    id: 'n8n', name: 'n8n', category: 'Automation', popular: true,
    summary: 'Workflow automation with persistent data and an encryption key.',
    image: 'n8nio/n8n:1.101.0', containerPort: 5678, hostPort: 5678, minRamMb: 1024,
    volumes: ['/home/node/.n8n'], env: { N8N_SECURE_COOKIE: 'false', WEBHOOK_URL: '${APP_URL}/' }, secrets: ['N8N_ENCRYPTION_KEY'],
    login: 'Create the owner account in the browser.', docs: 'https://docs.n8n.io/',
  },
  {
    id: 'node-red', name: 'Node-RED', category: 'Automation',
    summary: 'Flow-based automation for APIs and devices.',
    image: 'nodered/node-red:4.0', containerPort: 1880, hostPort: 1880, minRamMb: 512,
    volumes: ['/data'], privateByDefault: true, docs: 'https://nodered.org/docs/',
  },
  {
    id: 'changedetection', name: 'changedetection.io', category: 'Automation',
    summary: 'Watch web pages and get notified when they change.',
    image: 'ghcr.io/dgtlmoon/changedetection.io:0.50.14', containerPort: 5000, hostPort: 5000, minRamMb: 512,
    volumes: ['/datastore'], docs: 'https://github.com/dgtlmoon/changedetection.io/wiki',
  },
  {
    id: 'uptime-kuma', name: 'Uptime Kuma', category: 'Monitoring', popular: true,
    summary: 'Uptime monitoring, alerts, and status pages.',
    image: 'louislam/uptime-kuma:1.23.16', containerPort: 3001, hostPort: 3001, minRamMb: 512,
    volumes: ['/app/data'], login: 'Create the admin account in the browser.', docs: 'https://github.com/louislam/uptime-kuma/wiki',
  },
  {
    id: 'grafana', name: 'Grafana', category: 'Monitoring',
    summary: 'Dashboards and alerting for metrics and logs.',
    image: 'grafana/grafana:12.0.2', containerPort: 3000, hostPort: 3002, minRamMb: 512,
    volumes: ['/var/lib/grafana'], env: { GF_SECURITY_ADMIN_USER: 'admin', GF_SERVER_ROOT_URL: '${APP_URL}' }, secrets: ['GF_SECURITY_ADMIN_PASSWORD'],
    login: 'Sign in as admin with GF_SECURITY_ADMIN_PASSWORD.', docs: 'https://grafana.com/docs/grafana/latest/',
  },
  {
    id: 'prometheus', name: 'Prometheus', category: 'Monitoring', privateByDefault: true,
    summary: 'Metrics collection and time-series storage.',
    image: 'prom/prometheus:v3.4.2', containerPort: 9090, hostPort: 9090, minRamMb: 1024,
    volumes: ['/prometheus'], docs: 'https://prometheus.io/docs/',
  },
  {
    id: 'umami', name: 'Umami', category: 'Monitoring',
    summary: 'Privacy-focused website analytics on PostgreSQL.',
    image: 'ghcr.io/umami-software/umami:postgresql-v2.18.1', containerPort: 3000, hostPort: 3003, minRamMb: 1024,
    database: 'postgres', secrets: ['APP_SECRET'],
    dbEnv: { DATABASE_URL: 'postgresql://app:${DB_SECRET}@db:5432/app' },
    login: 'Default login is admin / umami. Change it immediately.', docs: 'https://umami.is/docs',
  },
  {
    id: 'metabase', name: 'Metabase', category: 'Monitoring',
    summary: 'Business intelligence dashboards on PostgreSQL.',
    image: 'metabase/metabase:v0.55.4', containerPort: 3000, hostPort: 3004, minRamMb: 2048,
    database: 'postgres',
    dbEnv: { MB_DB_TYPE: 'postgres', MB_DB_DBNAME: 'app', MB_DB_PORT: '5432', MB_DB_USER: 'app', MB_DB_PASS: '${DB_SECRET}', MB_DB_HOST: 'db' },
    login: 'Finish the Metabase setup in the browser.', docs: 'https://www.metabase.com/docs/latest/',
  },
  {
    id: 'dozzle', name: 'Dozzle', category: 'Monitoring', privateByDefault: true,
    summary: 'Live log viewer for containers on this server.',
    image: 'amir20/dozzle:v8.13.4', containerPort: 8080, hostPort: 8888, minRamMb: 256,
    volumes: ['/var/run/docker.sock'], docs: 'https://dozzle.dev/',
  },
  {
    id: 'nextcloud', name: 'Nextcloud', category: 'Productivity', popular: true,
    summary: 'File sync, sharing, calendar, and contacts on MariaDB.',
    image: 'nextcloud:31-apache', containerPort: 80, hostPort: 8085, minRamMb: 2048,
    volumes: ['/var/www/html'], database: 'mariadb',
    env: { NEXTCLOUD_ADMIN_USER: 'admin', NEXTCLOUD_TRUSTED_DOMAINS: '${APP_HOST}' }, secrets: ['NEXTCLOUD_ADMIN_PASSWORD'],
    dbEnv: { MYSQL_HOST: 'db', MYSQL_DATABASE: 'app', MYSQL_USER: 'app', MYSQL_PASSWORD: '${DB_SECRET}' },
    login: 'Sign in as admin with NEXTCLOUD_ADMIN_PASSWORD.', docs: 'https://docs.nextcloud.com/',
  },
  {
    id: 'odoo', name: 'Odoo', category: 'Productivity',
    summary: 'Business suite for CRM, sales, and accounting on PostgreSQL.',
    image: 'odoo:18.0', containerPort: 8069, hostPort: 8069, minRamMb: 2048,
    volumes: ['/var/lib/odoo', '/mnt/extra-addons'], database: 'postgres',
    dbEnv: { HOST: 'db', USER: 'app', PASSWORD: '${DB_SECRET}' },
    login: 'Create a database from the Odoo welcome screen.', docs: 'https://www.odoo.com/documentation/18.0/',
  },
  {
    id: 'mattermost', name: 'Mattermost', category: 'Productivity',
    summary: 'Team chat and collaboration on PostgreSQL.',
    image: 'mattermost/mattermost-team-edition:10.10', containerPort: 8065, hostPort: 8065, minRamMb: 2048,
    volumes: ['/mattermost/config', '/mattermost/data', '/mattermost/logs', '/mattermost/plugins'], database: 'postgres',
    env: { MM_SERVICESETTINGS_SITEURL: '${APP_URL}' },
    dbEnv: { MM_SQLSETTINGS_DRIVERNAME: 'postgres', MM_SQLSETTINGS_DATASOURCE: 'postgres://app:${DB_SECRET}@db:5432/app?sslmode=disable&connect_timeout=10' },
    login: 'Create the first account to become system admin.', docs: 'https://docs.mattermost.com/',
  },
  {
    id: 'filebrowser', name: 'File Browser', category: 'Productivity',
    summary: 'Web file manager for a folder on this server.',
    image: 'filebrowser/filebrowser:v2.32.0', containerPort: 80, hostPort: 8086, minRamMb: 256,
    volumes: ['/srv', '/database'],
    login: 'The initial admin password is printed in the app logs.', docs: 'https://filebrowser.org/',
  },
  {
    id: 'wikijs', name: 'Wiki.js', category: 'Productivity',
    summary: 'Team wiki and documentation on PostgreSQL.',
    image: 'ghcr.io/requarks/wiki:2.5', containerPort: 3000, hostPort: 3005, minRamMb: 1024,
    database: 'postgres',
    dbEnv: { DB_TYPE: 'postgres', DB_HOST: 'db', DB_PORT: '5432', DB_USER: 'app', DB_PASS: '${DB_SECRET}', DB_NAME: 'app' },
    login: 'Finish the Wiki.js setup in the browser.', docs: 'https://docs.requarks.io/',
  },
  {
    id: 'nocodb', name: 'NocoDB', category: 'Productivity',
    summary: 'Spreadsheet-style interface for databases.',
    image: 'nocodb/nocodb:0.263.8', containerPort: 8080, hostPort: 8087, minRamMb: 1024,
    volumes: ['/usr/app/data'], docs: 'https://nocodb.com/docs/product-docs',
  },
  {
    id: 'drawio', name: 'draw.io', category: 'Productivity',
    summary: 'Diagram editor for architecture and flowcharts.',
    image: 'jgraph/drawio:28.0.6', containerPort: 8080, hostPort: 8088, minRamMb: 512,
    docs: 'https://www.drawio.com/doc/',
  },
  {
    id: 'memos', name: 'Memos', category: 'Productivity',
    summary: 'Lightweight private note-taking.',
    image: 'neosmemo/memos:0.25.0', containerPort: 5230, hostPort: 5230, minRamMb: 256,
    volumes: ['/var/opt/memos'], docs: 'https://www.usememos.com/docs',
  },
  {
    id: 'freshrss', name: 'FreshRSS', category: 'Productivity',
    summary: 'Self-hosted RSS and Atom feed reader.',
    image: 'freshrss/freshrss:1.26.3', containerPort: 80, hostPort: 8091, minRamMb: 256,
    volumes: ['/var/www/FreshRSS/data', '/var/www/FreshRSS/extensions'], docs: 'https://freshrss.github.io/FreshRSS/',
  },
  {
    id: 'ollama', name: 'Ollama', category: 'AI', privateByDefault: true,
    summary: 'Run open language models through a local API.',
    image: 'ollama/ollama:0.9.6', containerPort: 11434, hostPort: 11434, minRamMb: 4096,
    volumes: ['/root/.ollama'], login: 'Pull a model with ollama pull inside the container.', docs: 'https://github.com/ollama/ollama/tree/main/docs',
  },
  {
    id: 'open-webui', name: 'Open WebUI', category: 'AI', popular: true,
    summary: 'Chat interface for Ollama and OpenAI-compatible APIs.',
    image: 'ghcr.io/open-webui/open-webui:v0.6.15', containerPort: 8080, hostPort: 3006, minRamMb: 1024,
    volumes: ['/app/backend/data'], env: { OLLAMA_BASE_URL: 'http://host.docker.internal:11434' }, secrets: ['WEBUI_SECRET_KEY'],
    login: 'The first account created becomes admin.', docs: 'https://docs.openwebui.com/',
  },
  {
    id: 'flowise', name: 'Flowise', category: 'AI',
    summary: 'Visual builder for LLM apps and agents.',
    image: 'flowiseai/flowise:3.0.3', containerPort: 3000, hostPort: 3007, minRamMb: 1024,
    volumes: ['/root/.flowise'], login: 'Create the admin account in the browser.', docs: 'https://docs.flowiseai.com/',
  },
  {
    id: 'anythingllm', name: 'AnythingLLM', category: 'AI',
    summary: 'Chat with your documents using local or hosted models.',
    image: 'mintplexlabs/anythingllm:1.8.3', containerPort: 3001, hostPort: 3008, minRamMb: 2048,
    volumes: ['/app/server/storage'], env: { STORAGE_DIR: '/app/server/storage' }, docs: 'https://docs.anythingllm.com/',
  },
  {
    id: 'jupyter', name: 'Jupyter Notebook', category: 'AI', privateByDefault: true,
    summary: 'Interactive Python notebooks protected by a token.',
    image: 'quay.io/jupyter/scipy-notebook:2025-06-30', containerPort: 8888, hostPort: 8889, minRamMb: 2048,
    volumes: ['/home/jovyan/work'], secrets: ['JUPYTER_TOKEN'],
    login: 'Sign in with JUPYTER_TOKEN.', docs: 'https://jupyter-docker-stacks.readthedocs.io/',
  },
  {
    id: 'nginx-proxy-manager', name: 'Nginx Proxy Manager', category: 'Networking', popular: true,
    summary: 'Reverse proxy with a web console and certificate management.',
    image: 'jc21/nginx-proxy-manager:2.12.6', containerPort: 81, hostPort: 81, minRamMb: 512,
    volumes: ['/data', '/etc/letsencrypt'],
    login: 'Default login is admin@example.com / changeme. Change it immediately.', docs: 'https://nginxproxymanager.com/guide/',
  },
  {
    id: 'caddy', name: 'Caddy', category: 'Networking',
    summary: 'Web server and reverse proxy with automatic HTTPS support.',
    image: 'caddy:2.10-alpine', containerPort: 80, hostPort: 8092, minRamMb: 256,
    volumes: ['/data', '/config', '/etc/caddy'], docs: 'https://caddyserver.com/docs/',
  },
  {
    id: 'traefik', name: 'Traefik', category: 'Networking', privateByDefault: true,
    summary: 'Container-aware reverse proxy with its dashboard.',
    image: 'traefik:v3.4', containerPort: 8080, hostPort: 8093, minRamMb: 256,
    volumes: ['/var/run/docker.sock'], command: ['--api.insecure=true', '--providers.docker=true', '--providers.docker.exposedbydefault=false'],
    docs: 'https://doc.traefik.io/traefik/',
  },
  {
    id: 'adguard', name: 'AdGuard Home', category: 'Networking', privateByDefault: true,
    summary: 'DNS filtering console for ads and trackers.',
    image: 'adguard/adguardhome:v0.107.63', containerPort: 3000, hostPort: 3009, minRamMb: 256,
    volumes: ['/opt/adguardhome/work', '/opt/adguardhome/conf'], docs: 'https://adguard-dns.io/kb/adguard-home/overview/',
  },
  {
    id: 'vaultwarden', name: 'Vaultwarden', category: 'Security', popular: true,
    summary: 'Bitwarden-compatible password manager. Needs HTTPS in front for browser use.',
    image: 'vaultwarden/server:1.34.1', containerPort: 80, hostPort: 8094, minRamMb: 256,
    volumes: ['/data'], env: { DOMAIN: '${APP_URL}' }, secrets: ['ADMIN_TOKEN'],
    login: 'Open /admin with ADMIN_TOKEN.', docs: 'https://github.com/dani-garcia/vaultwarden/wiki',
  },
  {
    id: 'keycloak', name: 'Keycloak', category: 'Security',
    summary: 'Identity and single sign-on server on PostgreSQL.',
    image: 'quay.io/keycloak/keycloak:26.3', containerPort: 8080, hostPort: 8095, minRamMb: 2048,
    database: 'postgres', command: ['start-dev'],
    env: { KC_BOOTSTRAP_ADMIN_USERNAME: 'admin' }, secrets: ['KC_BOOTSTRAP_ADMIN_PASSWORD'],
    dbEnv: { KC_DB: 'postgres', KC_DB_URL: 'jdbc:postgresql://db:5432/app', KC_DB_USERNAME: 'app', KC_DB_PASSWORD: '${DB_SECRET}' },
    login: 'Sign in as admin with KC_BOOTSTRAP_ADMIN_PASSWORD.', docs: 'https://www.keycloak.org/documentation',
  },
  {
    id: 'jellyfin', name: 'Jellyfin', category: 'Media',
    summary: 'Media server for video, music, and photos.',
    image: 'jellyfin/jellyfin:10.10.7', containerPort: 8096, hostPort: 8096, minRamMb: 2048,
    volumes: ['/config', '/cache', '/media'], docs: 'https://jellyfin.org/docs/',
  },
  {
    id: 'navidrome', name: 'Navidrome', category: 'Media',
    summary: 'Personal music streaming server.',
    image: 'deluan/navidrome:0.57.0', containerPort: 4533, hostPort: 4533, minRamMb: 512,
    volumes: ['/data', '/music'], docs: 'https://www.navidrome.org/docs/',
  },
  {
    id: 'audiobookshelf', name: 'Audiobookshelf', category: 'Media',
    summary: 'Audiobook and podcast server.',
    image: 'ghcr.io/advplyr/audiobookshelf:2.26.0', containerPort: 80, hostPort: 13378, minRamMb: 512,
    volumes: ['/audiobooks', '/podcasts', '/config', '/metadata'], docs: 'https://www.audiobookshelf.org/docs/',
  },
  {
    id: 'syncthing', name: 'Syncthing', category: 'Productivity', privateByDefault: true,
    summary: 'Peer-to-peer file synchronization.',
    image: 'syncthing/syncthing:1.29.7', containerPort: 8384, hostPort: 8384, minRamMb: 512,
    volumes: ['/var/syncthing'], docs: 'https://docs.syncthing.net/',
  },
  {
    id: 'mailpit', name: 'Mailpit', category: 'Development', privateByDefault: true,
    summary: 'Email testing inbox for development.',
    image: 'axllent/mailpit:v1.27.0', containerPort: 8025, hostPort: 8025, minRamMb: 256,
    docs: 'https://mailpit.axllent.org/docs/',
  },
  {
    id: 'home-assistant', name: 'Home Assistant', category: 'Automation',
    summary: 'Home automation hub.',
    image: 'ghcr.io/home-assistant/home-assistant:2025.7.1', containerPort: 8123, hostPort: 8123, minRamMb: 1024,
    volumes: ['/config'], docs: 'https://www.home-assistant.io/docs/',
  },
];

export const APP_CATEGORIES: AppCategory[] = Array.from(new Set(APP_CATALOG.map((app) => app.category)));

export function catalogApp(id: string): CatalogApp | undefined {
  return APP_CATALOG.find((app) => app.id === id);
}
