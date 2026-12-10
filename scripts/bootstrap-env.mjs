#!/usr/bin/env node
/**
 * Runtime self-healing environment bootstrap for ELSxGlobal / VaultHost.
 *
 * Ensures JWT_SECRET (>=32 chars, matching GoTrue/PostgREST SHA-256 derivation
 * from POSTGRES_PASSWORD when unset/placeholder/short), matching HS256 ANON_KEY
 * & SERVICE_ROLE_KEY, ADMIN_SECRET, AUDIT_SIGNING_KEY, DATABASE_URL, and
 * SUPABASE_URL are valid before migrations and Next.js startup.
 *
 * Writes POSIX-safe `export KEY='val'` lines to /tmp/.elsx-runtime-env (or argv[2]).
 * Never logs secret values.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const DEFAULT_PG_PASS = 'postgres_standalone_pwd_2026';

export function deriveSha256Hex(domain, secretSeed) {
  return crypto.createHash('sha256').update(`${domain}${secretSeed}`).digest('hex');
}

export function isWeakOrPlaceholder(value, minLen = 1) {
  if (!value || typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (trimmed.length < minLen) return true;
  return /placeholder|CHANGE_ME/i.test(trimmed);
}

export function signHs256Jwt(payload, secret) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyHs256Jwt(token, secret, expectedRole) {
  if (!token || typeof token !== 'string' || !secret) return false;
  const parts = token.trim().split('.');
  if (parts.length !== 3) return false;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return false;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (expectedRole && payload.role !== expectedRole) return false;
    if (typeof payload.exp === 'number' && payload.exp < Math.floor(Date.now() / 1000)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function escapeShValue(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

export function resolveRuntimeEnv(env = process.env) {
  const pgPass = isWeakOrPlaceholder(env.POSTGRES_PASSWORD, 1)
    ? DEFAULT_PG_PASS
    : env.POSTGRES_PASSWORD;

  const actions = [];

  // 1. JWT_SECRET — must match supabase/auth/entrypoint.sh & supabase/rest/entrypoint.sh
  let jwtSecret = env.JWT_SECRET;
  if (isWeakOrPlaceholder(jwtSecret, 32)) {
    jwtSecret = deriveSha256Hex('elsxglobal:jwt:v1:', pgPass);
    actions.push('derived JWT_SECRET from POSTGRES_PASSWORD (was missing or <32 chars)');
  }

  // 2. ANON_KEY — verify signature against effective JWT_SECRET
  const anonCandidates = [env.ANON_KEY, env.NEXT_PUBLIC_SUPABASE_ANON_KEY];
  let anonKey = anonCandidates.find(
    (k) => !isWeakOrPlaceholder(k, 20) && verifyHs256Jwt(k, jwtSecret, 'anon')
  );
  if (!anonKey) {
    anonKey = signHs256Jwt(
      { role: 'anon', iss: 'supabase', iat: 1732000000, exp: 2047564800 },
      jwtSecret
    );
    actions.push('signed matching ANON_KEY for active JWT_SECRET');
  }

  // 3. SERVICE_ROLE_KEY — verify signature against effective JWT_SECRET
  const serviceCandidates = [
    env.SUPABASE_SERVICE_ROLE_KEY,
    env.SERVICE_ROLE_KEY,
    env.SERVICE_KEY,
  ];
  let serviceRoleKey = serviceCandidates.find(
    (k) => !isWeakOrPlaceholder(k, 20) && verifyHs256Jwt(k, jwtSecret, 'service_role')
  );
  if (!serviceRoleKey) {
    serviceRoleKey = signHs256Jwt(
      { role: 'service_role', iss: 'supabase', iat: 1732000000, exp: 2047564800 },
      jwtSecret
    );
    actions.push('signed matching SERVICE_ROLE_KEY for active JWT_SECRET');
  }

  // 4. ADMIN_SECRET & AUDIT_SIGNING_KEY
  let adminSecret = env.ADMIN_SECRET;
  if (isWeakOrPlaceholder(adminSecret, 16)) {
    adminSecret = deriveSha256Hex('elsxglobal:admin:v1:', pgPass);
    actions.push('derived ADMIN_SECRET from POSTGRES_PASSWORD');
  }

  let auditSigningKey = env.AUDIT_SIGNING_KEY;
  if (isWeakOrPlaceholder(auditSigningKey, 16)) {
    auditSigningKey = deriveSha256Hex('elsxglobal:audit:v1:', pgPass);
    actions.push('derived AUDIT_SIGNING_KEY from POSTGRES_PASSWORD');
  }

  // 5. Internal connectivity. Never point the server at the public website or
  // the flaky container_name supabase-db. Those break auth and every data read.
  const configuredSupabase = (env.SUPABASE_URL || '').trim();
  const supabaseUrl =
    configuredSupabase.startsWith('http://') && !/elsxglobal\.com/i.test(configuredSupabase)
      ? configuredSupabase.replace(/\/+$/, '')
      : 'http://api-gw:8000';

  let databaseUrl = isWeakOrPlaceholder(env.DATABASE_URL, 12)
    ? `postgresql://postgres:${encodeURIComponent(pgPass)}@db:5432/postgres`
    : env.DATABASE_URL;
  if (/supabase-db|elsxglobal\.com/i.test(databaseUrl)) {
    databaseUrl = `postgresql://postgres:${encodeURIComponent(pgPass)}@db:5432/postgres`;
  }

  const exportsMap = {
    JWT_SECRET: jwtSecret,
    ANON_KEY: anonKey,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
    SERVICE_ROLE_KEY: serviceRoleKey,
    SERVICE_KEY: serviceRoleKey,
    SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
    ADMIN_SECRET: adminSecret,
    AUDIT_SIGNING_KEY: auditSigningKey,
    SUPABASE_URL: supabaseUrl,
    DATABASE_URL: databaseUrl,
  };

  return { exportsMap, actions };
}

function main() {
  const outFile = process.argv[2] || '/tmp/.elsx-runtime-env';
  const { exportsMap, actions } = resolveRuntimeEnv(process.env);

  const lines = Object.entries(exportsMap).map(
    ([key, val]) => `export ${key}=${escapeShValue(val)}`
  );
  fs.writeFileSync(outFile, `${lines.join('\n')}\n`, { encoding: 'utf8', mode: 0o600 });

  if (actions.length > 0) {
    console.error(`[bootstrap-env] Self-healed runtime env: ${actions.join('; ')}`);
  } else {
    console.error('[bootstrap-env] All runtime secrets verified cleanly.');
  }
}

const isEntry =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntry) {
  main();
}
