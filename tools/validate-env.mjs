#!/usr/bin/env node
/**
 * tools/validate-env.mjs — Pre-Flight Deployment & Environment Validator
 * =========================================================================
 *
 * Catches configuration mistakes BEFORE `docker compose up --build` or Coolify
 * deployment so fresh deployments and updates never fail silently at runtime.
 *
 * CHECKS PERFORMED
 * ----------------
 *  1. Required environment variables exist & are not default placeholders
 *  2. Secret strength checks (POSTGRES_PASSWORD >= 16, JWT_SECRET >= 32, PG_META_CRYPTO_KEY >= 32)
 *  3. Cryptographic JWT check: verifies ANON_KEY & SERVICE_ROLE_KEY signatures match JWT_SECRET
 *  4. Production URL check (--prod): verifies NEXT_PUBLIC_SUPABASE_URL is NOT http://api-gw:8000
 *  5. Payment check (--prod): verifies Razorpay keys & webhook secret
 *  6. Key bundle generator (--print-keys): outputs a fresh matching secret + JWT set
 *
 * USAGE
 * -----
 *   node tools/validate-env.mjs               # standard validation (.env + process.env)
 *   node tools/validate-env.mjs --prod        # strict production readiness check
 *   node tools/validate-env.mjs --print-keys  # generate fresh Coolify env secret bundle
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function signHs256Jwt(payload, secret) {
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');
  return `${headerB64}.${payloadB64}.${sigB64}`;
}

if (process.argv.includes('--print-keys')) {
  const jwtSecret = crypto.randomBytes(32).toString('hex');
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + 10 * 365 * 24 * 60 * 60; // 10 years
  const anonKey = signHs256Jwt({ role: 'anon', iss: 'supabase', iat, exp }, jwtSecret);
  const serviceKey = signHs256Jwt({ role: 'service_role', iss: 'supabase', iat, exp }, jwtSecret);
  console.log('# Fresh Production Secret Bundle (paste into Coolify Env Vars before build)');
  console.log(`POSTGRES_PASSWORD=${crypto.randomBytes(24).toString('hex')}`);
  console.log(`JWT_SECRET=${jwtSecret}`);
  console.log(`NEXT_PUBLIC_SUPABASE_ANON_KEY=${anonKey}`);
  console.log(`SUPABASE_SERVICE_ROLE_KEY=${serviceKey}`);
  console.log(`ADMIN_SECRET=${crypto.randomBytes(32).toString('hex')}`);
  console.log(`ADMIN_SETUP_SECRET=${crypto.randomBytes(24).toString('hex')}`);
  console.log(`AUDIT_SIGNING_KEY=${crypto.randomBytes(32).toString('hex')}`);
  console.log(`PG_META_CRYPTO_KEY=${crypto.randomBytes(16).toString('hex')}`);
  process.exit(0);
}

// Load .env if present (without overriding explicit process.env vars)
for (const envName of ['.env.local', '.env']) {
  const envPath = path.join(ROOT, envName);
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq < 0) continue;
      const k = line.slice(0, eq).trim();
      const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (!(k in process.env)) process.env[k] = v;
    }
  }
}

const IS_PROD = process.argv.includes('--prod') || process.env.NODE_ENV === 'production';

const errors = [];
const warnings = [];
const passed = [];

function verifyHs256Jwt(token, secret, label) {
  const parts = token.split('.');
  if (parts.length !== 3) {
    errors.push(`${label} is not a valid 3-part JWT.`);
    return null;
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');
  const bufA = Buffer.from(sigB64);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    errors.push(
      `${label} signature DOES NOT MATCH JWT_SECRET! Regenerate ${label} with the active JWT_SECRET.`
    );
    return null;
  }
  try {
    return JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    errors.push(`${label} payload is not valid JSON.`);
    return null;
  }
}

const placeholderPatterns = ['CHANGE_ME', 'placeholder', 'postgres_standalone_pwd_2026', 'very-secure-key'];
function looksLikePlaceholder(val) {
  if (!val) return true;
  return placeholderPatterns.some((p) => val.includes(p));
}

// 1. POSTGRES_PASSWORD
const pgPwd = process.env.POSTGRES_PASSWORD || '';
if (!pgPwd) {
  errors.push('POSTGRES_PASSWORD is missing.');
} else if (IS_PROD && looksLikePlaceholder(pgPwd)) {
  errors.push('POSTGRES_PASSWORD still uses a default/placeholder value in production.');
} else if (pgPwd.length < 16) {
  warnings.push(`POSTGRES_PASSWORD is short (${pgPwd.length} chars). Recommend >= 32 hex chars.`);
} else {
  passed.push('POSTGRES_PASSWORD configured');
}

// 2. JWT_SECRET + Key Signature Matching
const jwtSecret = process.env.JWT_SECRET || '';
if (!jwtSecret) {
  if (IS_PROD) errors.push('JWT_SECRET is missing.');
  else warnings.push('JWT_SECRET not set in .env (docker-compose default will be used for local dev).');
} else {
  if (IS_PROD && looksLikePlaceholder(jwtSecret)) {
    errors.push('JWT_SECRET uses default placeholder in production.');
  } else if (jwtSecret.length < 32) {
    errors.push(`JWT_SECRET must be at least 32 characters (currently ${jwtSecret.length}).`);
  } else {
    passed.push('JWT_SECRET length valid');
  }

  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.ANON_KEY || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY || '';
  if (anonKey && !anonKey.includes('placeholder')) {
    const claims = verifyHs256Jwt(anonKey, jwtSecret, 'NEXT_PUBLIC_SUPABASE_ANON_KEY');
    if (claims?.role === 'anon') passed.push('ANON_KEY cryptographically matches JWT_SECRET');
    else if (claims) errors.push(`ANON_KEY has unexpected role '${claims.role}' (expected 'anon').`);
  } else {
    errors.push('NEXT_PUBLIC_SUPABASE_ANON_KEY is missing or placeholder.');
  }

  if (serviceKey && !serviceKey.includes('placeholder')) {
    const claims = verifyHs256Jwt(serviceKey, jwtSecret, 'SUPABASE_SERVICE_ROLE_KEY');
    if (claims?.role === 'service_role') passed.push('SERVICE_ROLE_KEY cryptographically matches JWT_SECRET');
    else if (claims) errors.push(`SERVICE_ROLE_KEY has unexpected role '${claims.role}' (expected 'service_role').`);
  } else {
    errors.push('SUPABASE_SERVICE_ROLE_KEY is missing or placeholder.');
  }
}

// 3. Public URL checks
const pubUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || '';
if (!pubUrl) {
  errors.push('NEXT_PUBLIC_SUPABASE_URL is missing.');
} else if (IS_PROD && (pubUrl.includes('api-gw') || pubUrl.includes('localhost') || pubUrl.includes('placeholder'))) {
  errors.push(
    `NEXT_PUBLIC_SUPABASE_URL='${pubUrl}' is unreachable from user browsers in production! Set it to your public HTTPS domain BEFORE building.`
  );
} else {
  passed.push(`NEXT_PUBLIC_SUPABASE_URL=${pubUrl}`);
}

if (!siteUrl) {
  warnings.push('NEXT_PUBLIC_SITE_URL is unset.');
} else if (IS_PROD && siteUrl.endsWith('/')) {
  warnings.push('NEXT_PUBLIC_SITE_URL should not have a trailing slash.');
} else {
  passed.push(`NEXT_PUBLIC_SITE_URL=${siteUrl}`);
}

// 4. Security Secrets
const adminSecret = process.env.ADMIN_SECRET || '';
if (!adminSecret || (IS_PROD && looksLikePlaceholder(adminSecret))) {
  if (IS_PROD) errors.push('ADMIN_SECRET must be set to a random >=32 char secret in production.');
  else warnings.push('ADMIN_SECRET not set — x-admin-secret machine auth disabled.');
} else {
  passed.push('ADMIN_SECRET configured');
}

const cryptoKey = process.env.PG_META_CRYPTO_KEY || '';
if (cryptoKey && cryptoKey.length !== 32) {
  warnings.push(`PG_META_CRYPTO_KEY should be 32 chars (currently ${cryptoKey.length}).`);
}

// 5. Razorpay
const rzpKeyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '';
const rzpSecret = process.env.RAZORPAY_KEY_SECRET || '';
const rzpWebhook = process.env.RAZORPAY_WEBHOOK_SECRET || '';
if (IS_PROD) {
  if (!rzpKeyId || rzpKeyId.includes('placeholder') || rzpKeyId.includes('CHANGE_ME')) {
    errors.push('NEXT_PUBLIC_RAZORPAY_KEY_ID missing or placeholder in production.');
  }
  if (!rzpSecret || looksLikePlaceholder(rzpSecret)) {
    errors.push('RAZORPAY_KEY_SECRET missing or placeholder in production.');
  }
  if (!rzpWebhook || looksLikePlaceholder(rzpWebhook)) {
    errors.push('RAZORPAY_WEBHOOK_SECRET missing or placeholder in production.');
  }
}

console.log(`\n=== ELSxGlobal Environment Pre-Flight (${IS_PROD ? 'PRODUCTION' : 'STANDARD'}) ===\n`);
for (const p of passed) console.log(`  [PASS] ${p}`);
for (const w of warnings) console.warn(`  [WARN] ${w}`);
for (const e of errors) console.error(`  [FAIL] ${e}`);

console.log(`\nSummary: ${passed.length} passed, ${warnings.length} warning(s), ${errors.length} failure(s)\n`);
process.exit(errors.length > 0 ? 1 : 0);
