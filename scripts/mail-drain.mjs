#!/usr/bin/env node
/**
 * Retry due transactional mail from the outbox.
 * Usage: node scripts/mail-drain.mjs
 */
import { loadAdminSecret } from './load-admin-secret.mjs';

const base =
  process.env.MAIL_DRAIN_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NOTIFICATION_COLLECT_URL ||
  '';
const secret = loadAdminSecret();

if (!base || !secret) {
  console.error('[mail-drain] Missing SITE_URL or ADMIN_SECRET');
  process.exit(1);
}

const url = `${String(base).replace(/\/+$/, '')}/api/platform/mail/drain`;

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
  console.error('[mail-drain] failed', res.status, text.slice(0, 400));
  process.exit(1);
}
console.log('[mail-drain] ok', text.slice(0, 400));
