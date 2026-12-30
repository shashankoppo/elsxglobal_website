#!/usr/bin/env node
/**
 * Domain registrar sync cron entry.
 * Usage: node scripts/domain-sync.mjs
 * Requires ADMIN_SECRET + public site URL (or DOMAIN_SYNC_URL).
 */
import { loadAdminSecret } from './load-admin-secret.mjs';

const base = process.env.DOMAIN_SYNC_URL || process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const secret = loadAdminSecret();

if (!base || !secret) {
  console.error('[domain-sync] Missing DOMAIN_SYNC_URL/SITE_URL or ADMIN_SECRET');
  process.exit(1);
}

const res = await fetch(`${String(base).replace(/\/+$/, '')}/api/platform/domains/sync/`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
  body: '{}',
});

const text = await res.text();
if (!res.ok) {
  console.error('[domain-sync] failed', res.status, text.slice(0, 400));
  process.exit(1);
}
console.log('[domain-sync] ok', text.slice(0, 400));
