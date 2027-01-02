#!/usr/bin/env node
/**
 * VaultDNS delegation, reconciliation, and query-meter collector.
 * Usage: node scripts/dns-collect.mjs
 */
import { loadAdminSecret } from './load-admin-secret.mjs';

const base =
  process.env.DNS_COLLECT_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  '';
const secret = loadAdminSecret();

if (!base || !secret) {
  console.error('[dns-collect] Missing DNS_COLLECT_URL/SITE_URL or ADMIN_SECRET');
  process.exit(1);
}

const url = `${String(base).replace(/\/+$/, '')}/api/platform/dns/collect`;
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
  console.error('[dns-collect] failed', res.status, text.slice(0, 400));
  process.exit(1);
}
console.log('[dns-collect] ok', text.slice(0, 400));
