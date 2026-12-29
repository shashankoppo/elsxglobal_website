/** Sealed secrets, signed identity tokens, and guarded outbound requests. */

import crypto from 'crypto';
import dns from 'dns';
import https from 'https';
import net from 'net';
import { one, sql } from './db';

function sealKey(): Buffer {
  const base = process.env.JWT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base) throw new Error('JWT_SECRET environment variable is required');
  return crypto.createHmac('sha256', base).update('zerotrust-seal-v1').digest();
}

export function seal(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', sealKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), enc.toString('base64url')].join('.');
}

export function unseal(sealed: string): string | null {
  try {
    const [v, iv, tag, enc] = sealed.split('.');
    if (v !== 'v1' || !iv || !tag || enc === undefined) return null;
    const d = crypto.createDecipheriv('aes-256-gcm', sealKey(), Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64url')), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export type Jwk = JsonWebKey & { kid?: string; use?: string; alg?: string };
type SigningKey = { kid: string; publicJwk: Jwk; privateKey: crypto.KeyObject };
const keys = new Map<string, { at: number; key: SigningKey }>();

export async function createSigningKey(owner: string): Promise<void> {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const kid = crypto.randomBytes(8).toString('hex');
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'RS256' };
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  await sql(
    `INSERT INTO zt_keys (user_id, kid, public_jwk, private_cipher) VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id) DO UPDATE SET kid = EXCLUDED.kid, public_jwk = EXCLUDED.public_jwk, private_cipher = EXCLUDED.private_cipher, created_at = now()`,
    [owner, kid, JSON.stringify(jwk), seal(pem)],
  );
  keys.delete(owner);
}

export async function signingKey(owner: string): Promise<SigningKey> {
  const hit = keys.get(owner);
  if (hit && Date.now() - hit.at < 60_000) return hit.key;
  let row = await one('SELECT kid, public_jwk, private_cipher FROM zt_keys WHERE user_id = $1', [owner]);
  let pem = row ? unseal(String(row.private_cipher)) : null;
  if (!row || !pem) {
    await createSigningKey(owner);
    row = await one('SELECT kid, public_jwk, private_cipher FROM zt_keys WHERE user_id = $1', [owner]);
    pem = row ? unseal(String(row.private_cipher)) : null;
  }
  if (!row || !pem) throw new Error('Signing key unavailable');
  const key = { kid: String(row.kid), publicJwk: row.public_jwk as Jwk, privateKey: crypto.createPrivateKey(pem) };
  keys.set(owner, { at: Date.now(), key });
  return key;
}

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

export function signJwt(key: Pick<SigningKey, 'kid' | 'privateKey'>, claims: Record<string, unknown>): string {
  const body = `${b64({ alg: 'RS256', typ: 'JWT', kid: key.kid })}.${b64(claims)}`;
  return `${body}.${crypto.sign('sha256', Buffer.from(body), key.privateKey).toString('base64url')}`;
}

/** Verifies an RS256 or ES256 JWT against a key set and checks expiry. */
export function verifyJwt(token: string, jwks: Jwk[]): Record<string, unknown> | null {
  try {
    const [h, p, s, extra] = token.split('.');
    if (!h || !p || !s || extra !== undefined) return null;
    const header = JSON.parse(Buffer.from(h, 'base64url').toString()) as { alg?: string; kid?: string };
    const alg = header.alg;
    if (alg !== 'RS256' && alg !== 'ES256') return null;
    const candidates = jwks.filter((k) => (!header.kid || k.kid === header.kid) && k.kty === (alg === 'RS256' ? 'RSA' : 'EC'));
    const data = Buffer.from(`${h}.${p}`);
    const sig = Buffer.from(s, 'base64url');
    const valid = candidates.some((k) => {
      const key = crypto.createPublicKey({ key: k, format: 'jwk' });
      return crypto.verify('sha256', data, alg === 'ES256' ? { key, dsaEncoding: 'ieee-p1363' } : key, sig);
    });
    if (!valid) return null;
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString()) as Record<string, unknown>;
    const now = Date.now() / 1000;
    if (typeof claims.exp !== 'number' || claims.exp < now - 60) return null;
    if (typeof claims.nbf === 'number' && claims.nbf > now + 60) return null;
    return claims;
  } catch {
    return null;
  }
}

export function isPrivateAddress(ip: string): boolean {
  const a = ip.toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(a)) {
    const [x, y] = a.split('.').map(Number);
    return x === 0 || x === 10 || x === 127 || x >= 224 || (x === 100 && y >= 64 && y <= 127) || (x === 169 && y === 254)
      || (x === 172 && y >= 16 && y <= 31) || (x === 192 && (y === 168 || y === 0)) || (x === 198 && (y === 18 || y === 19));
  }
  if (!net.isIPv6(a)) return true;
  return a === '::' || a === '::1' || /^(fc|fd|fe[89ab]|ff|64:ff9b|2002|2001:0?:|::)/.test(a);
}

const guardedLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '', 4);
    const list = addresses as dns.LookupAddress[];
    if (!list.length || list.some((x) => isPrivateAddress(x.address))) {
      return callback(new Error('Address is not public'), '', 4);
    }
    if ((options as dns.LookupOptions).all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

/** HTTPS request to a public host only. Redirects are not followed. */
export function publicRequest(url: string, init: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number } = {}): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    let target: URL;
    try {
      target = new URL(url);
    } catch {
      return reject(new Error('Invalid URL'));
    }
    const host = target.hostname.replace(/^\[|\]$/g, '');
    if (target.protocol !== 'https:' || (net.isIP(host) && isPrivateAddress(host))) return reject(new Error('URL is not allowed'));
    const req = https.request(target, {
      method: init.method || 'GET',
      headers: { accept: 'application/json', 'user-agent': 'VaultHost-ZeroTrust/2', ...init.headers, ...(init.body ? { 'content-length': String(Buffer.byteLength(init.body)) } : {}) },
      lookup: guardedLookup,
      timeout: init.timeoutMs || 8000,
    }, (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (c: Buffer) => {
        size += c.length;
        if (size > 512_000) req.destroy(new Error('Response too large'));
        else chunks.push(c);
      });
      res.on('end', () => resolve({ status: res.statusCode || 0, text: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('Timed out')));
    req.on('error', reject);
    req.end(init.body);
  });
}

export async function publicJson<T = Record<string, unknown>>(url: string, init?: Parameters<typeof publicRequest>[1]): Promise<T> {
  const res = await publicRequest(url, init);
  if (res.status < 200 || res.status >= 300) throw new Error(`Upstream status ${res.status}`);
  return JSON.parse(res.text) as T;
}
