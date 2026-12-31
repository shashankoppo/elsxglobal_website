#!/usr/bin/env node
/**
 * Portal alert evaluation cron entry.
 * Usage: node scripts/alert-collect.mjs
 * Requires ADMIN_SECRET + public site URL (or ALERT_COLLECT_URL).
 */
import { loadAdminSecret } from './load-admin-secret.mjs';

const base =
  process.env.ALERT_COLLECT_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  '';
const secret = loadAdminSecret();

if (!base || !secret) {
  console.error('[alert-collect] Missing ALERT_COLLECT_URL/SITE_URL or ADMIN_SECRET');
  process.exit(1);
}

const url = `${String(base).replace(/\/+$/, '')}/api/platform/alerts/collect`;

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
  console.error('[alert-collect] failed', res.status, text.slice(0, 400));
  process.exit(1);
}
console.log('[alert-collect] ok', text.slice(0, 400));
