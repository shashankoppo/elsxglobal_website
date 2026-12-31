#!/usr/bin/env node
/**
 * Ecosystem monitor cron entry.
 * Usage: node scripts/ecosystem-collect.mjs
 */
import { loadAdminSecret } from './load-admin-secret.mjs';

const base =
  process.env.ECOSYSTEM_COLLECT_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  '';
const secret = loadAdminSecret();

if (!base || !secret) {
  console.error('[ecosystem-collect] Missing ECOSYSTEM_COLLECT_URL/SITE_URL or ADMIN_SECRET');
  process.exit(1);
}

const url = `${String(base).replace(/\/+$/, '')}/api/platform/monitor/collect`;
const res = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-admin-secret': secret,
  },
  body: '{}',
});
const text = await res.text();
if (!res.ok) {
  console.error('[ecosystem-collect] failed', res.status, text.slice(0, 400));
  process.exit(1);
}
console.log('[ecosystem-collect] ok', text.slice(0, 400));
