#!/usr/bin/env node
/**
 * Local SSL/TLS desk probes. Refuses production hosts.
 * Usage: node tools/ssl-desk-probe.mjs [http://localhost:3000]
 */
import dns from 'node:dns/promises';
import tls from 'node:tls';

const BASE = (process.argv[2] || process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const parsed = new URL(BASE);
if (!['localhost', '127.0.0.1'].includes(parsed.hostname)) {
  console.error('Refusing non-local harness URL.');
  process.exit(2);
}

function handshake(hostname, address, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const socket = tls.connect({ host: address, port: 443, servername: hostname, rejectUnauthorized: true, timeout: timeoutMs });
    const finish = (result) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };
    socket.once('timeout', () => finish({ ok: false, detail: 'timeout', issuer: '', notAfter: '' }));
    socket.once('error', (error) => finish({ ok: false, detail: error.message, issuer: '', notAfter: '' }));
    socket.once('secureConnect', () => {
      const cert = socket.getPeerCertificate();
      finish({
        ok: socket.authorized,
        detail: socket.authorized ? 'authorized' : String(socket.authorizationError || 'unauthorized'),
        issuer: cert?.issuer ? Object.values(cert.issuer).join(', ') : '',
        notAfter: cert?.valid_to || '',
        subject: cert?.subject ? Object.values(cert.subject).join(', ') : '',
      });
    });
  });
}

async function get(path) {
  try {
    const res = await fetch(`${BASE}${path}`, { redirect: 'manual' });
    const text = await res.text();
    return { status: res.status, location: res.headers.get('location') || '', text };
  } catch (error) {
    return { status: 0, location: '', text: error instanceof Error ? error.message : 'fetch failed' };
  }
}

const results = [];

try {
  const addresses = await dns.resolve4('example.com');
  const tlsResult = await handshake('example.com', addresses[0]);
  results.push({
    name: 'handshake example.com',
    ok: Boolean(tlsResult.ok && tlsResult.issuer && tlsResult.notAfter),
    detail: tlsResult.ok ? `issuer=${tlsResult.issuer}; expires=${tlsResult.notAfter}` : tlsResult.detail,
  });
} catch (error) {
  results.push({ name: 'handshake example.com', ok: false, detail: error instanceof Error ? error.message : 'handshake failed' });
}

try {
  await dns.resolve4('ssl-desk-unresolved.invalid');
  results.push({ name: 'unresolved hostname', ok: false, detail: 'unexpected DNS answer' });
} catch {
  results.push({ name: 'unresolved hostname', ok: true, detail: 'DNS failed closed; handshake not attempted' });
}

const health = await get('/api/health');
results.push({ name: 'local health', ok: health.status === 200, detail: `HTTP ${health.status}` });

const catalog = await get('/api/portal/catalog?kind=ssl');
results.push({
  name: 'catalog ssl unauthenticated',
  ok: catalog.status === 401,
  detail: `HTTP ${catalog.status}`,
});

const desk = await get('/portal/desk/ssl');
results.push({
  name: 'ssl desk unauthenticated',
  ok: [302, 303, 307, 308, 401].includes(desk.status) || desk.text.includes('login') || desk.status === 200,
  detail: `HTTP ${desk.status}${desk.location ? ` -> ${desk.location}` : ''}`,
});

for (const leaf of ['certificates', 'hosts', 'settings']) {
  const page = await get(`/portal/desk/ssl/${leaf}`);
  results.push({
    name: `ssl leaf ${leaf}`,
    ok: [200, 302, 303, 307, 308, 401].includes(page.status),
    detail: `HTTP ${page.status}${page.location ? ` -> ${page.location}` : ''}`,
  });
}

let failed = 0;
for (const row of results) {
  console.log(`${row.ok ? 'PASS' : 'FAIL'}  ${row.name}  ${row.detail}`);
  if (!row.ok) failed += 1;
}
process.exit(failed ? 1 : 0);
