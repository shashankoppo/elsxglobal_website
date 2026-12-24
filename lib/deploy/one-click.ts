/**
 * One-click app catalog.
 * The portal route runs the command over SSH only after credentials are
 * delivered, and only against the host recorded on that service. Otherwise it
 * stores the command for the customer to run. JSON never includes the password.
 */

export interface OneClickApp {
  id: string;
  name: string;
  summary: string;
  command: string;
}

export const ONE_CLICK_APPS: OneClickApp[] = [
  {
    id: 'wordpress',
    name: 'WordPress',
    summary: 'Nginx, PHP, and MariaDB with a WordPress download in /var/www/html.',
    command: 'apt-get update && apt-get install -y nginx mariadb-server php-fpm php-mysql unzip curl && curl -fsSL https://wordpress.org/latest.tar.gz | tar -xz -C /var/www && mv /var/www/wordpress /var/www/html',
  },
  {
    id: 'next',
    name: 'Node + Nginx',
    summary: 'Node.js 20, PM2, and Nginx. You still deploy your own repository.',
    command: 'curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt-get install -y nodejs nginx && npm i -g pm2',
  },
  {
    id: 'docker',
    name: 'Docker Compose',
    summary: 'Docker Engine and the Compose plugin, so a compose file can be started on the server.',
    command: 'curl -fsSL https://get.docker.com | sh && apt-get install -y docker-compose-plugin',
  },
  {
    id: 'lemp',
    name: 'LEMP',
    summary: 'Nginx, MariaDB, and PHP-FPM. No application files are copied.',
    command: 'apt-get update && apt-get install -y nginx mariadb-server php-fpm php-mysql',
  },
];

export function oneClickApp(id: string): OneClickApp | undefined {
  return ONE_CLICK_APPS.find((app) => app.id === id);
}
