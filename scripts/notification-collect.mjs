#!/usr/bin/env node
/**
 * Daily renewal / notification collector cron entry.
 * Usage: node scripts/notification-collect.mjs
 * Requires ADMIN_SECRET + public site URL (or NOTIFICATION_COLLECT_URL).
 */
import { loadAdminSecret } from './load-admin-secret.mjs';

const base =
  process.env.NOTIFICATION_COLLECT_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.METER_COLLECT_URL ||
  '';
const secret = loadAdminSecret();

if (!base || !secret) {
  console.error('[notification-collect] Missing SITE_URL or ADMIN_SECRET');
  process.exit(1);
}

const url = `${String(base).replace(/\/+$/, '')}/api/platform/notifications/collect`;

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
  console.error('[notification-collect] failed', res.status, text.slice(0, 400));
  process.exit(1);
}
console.log('[notification-collect] ok', text.slice(0, 400));
