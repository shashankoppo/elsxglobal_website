#!/usr/bin/env node
/**
 * Retry failed desk/event bus deliveries.
 * Usage: node scripts/bus-drain.mjs
 */
import { loadAdminSecret } from './load-admin-secret.mjs';

const base =
  process.env.BUS_DRAIN_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NOTIFICATION_COLLECT_URL ||
  '';
const secret = loadAdminSecret();

if (!base || !secret) {
  console.error('[bus-drain] Missing SITE_URL or ADMIN_SECRET');
  process.exit(1);
}

const url = `${String(base).replace(/\/+$/, '')}/api/platform/bus/drain`;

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
  console.error('[bus-drain] failed', res.status, text.slice(0, 400));
  process.exit(1);
}
console.log('[bus-drain] ok', text.slice(0, 400));
