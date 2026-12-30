#!/usr/bin/env node
/**
 * Daily usage → supplemental invoice cron entry.
 * Usage: node scripts/usage-invoice.mjs [--dry-run]
 * Requires ADMIN_SECRET + public site URL.
 */
import { loadAdminSecret } from './load-admin-secret.mjs';

const dryRun = process.argv.includes('--dry-run');
const base =
  process.env.USAGE_INVOICE_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  '';
const secret = loadAdminSecret();

if (!base || !secret) {
  console.error('[usage-invoice] Missing USAGE_INVOICE_URL/SITE_URL or ADMIN_SECRET');
  process.exit(1);
}

const url = `${String(base).replace(/\/+$/, '')}/api/platform/usage/invoice`;

const res = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-admin-secret': secret,
  },
  body: JSON.stringify({ dryRun, limit: 500 }),
});

const text = await res.text();
if (!res.ok) {
  console.error('[usage-invoice] failed', res.status, text.slice(0, 400));
  process.exit(1);
}
console.log('[usage-invoice] ok', text.slice(0, 400));
