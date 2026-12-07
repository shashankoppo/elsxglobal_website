#!/usr/bin/env node
/**
 * generate-prod-secrets.mjs
 *
 * Prints Coolify-ready secrets (never writes to .env by default).
 * Usage:
 *   node tools/generate-prod-secrets.mjs
 *   node tools/generate-prod-secrets.mjs --json
 *
 * Paste into Coolify BEFORE rebuild. Regenerate anon/service keys must
 * use the same JWT_SECRET as GoTrue/PostgREST.
 */

import crypto from 'node:crypto';

function randHex(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function signHs256Jwt(payload, secret) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

const now = Math.floor(Date.now() / 1000);
const tenYears = now + 10 * 365 * 24 * 60 * 60;

const postgresPassword = randHex(32);
const jwtSecret = randHex(32);
const adminSecret = randHex(32);
const adminSetupSecret = randHex(32);
const auditSigningKey = randHex(32);
const pgMetaCryptoKey = randHex(16); // 32 hex chars = 16 bytes displayed as hex length 32

const anonKey = signHs256Jwt(
  { role: 'anon', iss: 'supabase', iat: now, exp: tenYears },
  jwtSecret
);
const serviceRoleKey = signHs256Jwt(
  { role: 'service_role', iss: 'supabase', iat: now, exp: tenYears },
  jwtSecret
);

const payload = {
  POSTGRES_PASSWORD: postgresPassword,
  JWT_SECRET: jwtSecret,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
  ANON_KEY: anonKey,
  SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
  SERVICE_ROLE_KEY: serviceRoleKey,
  ADMIN_SECRET: adminSecret,
  ADMIN_SETUP_SECRET: adminSetupSecret,
  AUDIT_SIGNING_KEY: auditSigningKey,
  PG_META_CRYPTO_KEY: pgMetaCryptoKey,
  NEXT_PUBLIC_SUPABASE_URL: 'https://www.elsxglobal.com',
  NEXT_PUBLIC_SITE_URL: 'https://www.elsxglobal.com',
  FULFILLMENT_MODE: 'manual',
  _notes: [
    'Set NEXT_PUBLIC_* before image build (bake-at-build).',
    'Add Razorpay keys from dashboard (not generated here).',
    'Configure SMTP_* for GoTrue + order email.',
    'Remove ADMIN_SETUP_SECRET after first admin bootstrap.',
    'Run: npm run validate-prod && npm run smoke-test -- https://www.elsxglobal.com',
  ],
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(payload, null, 2));
} else {
  console.log('# Coolify production secrets — generated locally. Do not commit.');
  console.log('# Copy into Coolify Environment, then rebuild the app image.\n');
  for (const [key, value] of Object.entries(payload)) {
    if (key.startsWith('_')) continue;
    console.log(`${key}=${value}`);
  }
  console.log('\n# Notes');
  for (const note of payload._notes) console.log(`# - ${note}`);
}
