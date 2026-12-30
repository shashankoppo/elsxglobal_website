/**
 * Cron hosts do not inherit Coolify env. Prefer process env, then the
 * root-only file written by scripts/cron-setup.sh.
 */
import { existsSync, readFileSync } from 'node:fs';

export function loadAdminSecret() {
  const fromEnv = String(process.env.ADMIN_SECRET || '').trim();
  if (fromEnv) return fromEnv;
  const file = process.env.CRON_ENV_FILE || '/opt/elsxglobal/.cron-env';
  if (!existsSync(file)) return '';
  try {
    const text = readFileSync(file, 'utf8');
    const match = text.match(/^ADMIN_SECRET=(.*)$/m);
    return match ? String(match[1] || '').trim().replace(/^['"]|['"]$/g, '') : '';
  } catch {
    return '';
  }
}
