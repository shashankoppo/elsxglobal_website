/**
 * Local harness probe for the domain renew/lock/transfer desk.
 * Reads only. Never calls a live registrar and never writes production data.
 *
 * Usage: node scripts/domain-lifecycle-probe.mjs [baseUrl]
 */
const base = String(process.argv[2] || 'http://localhost:3000').replace(/\/+$/, '');

async function probe(path, init) {
  const url = `${base}${path}`;
  try {
    const res = await fetch(url, { redirect: 'manual', cache: 'no-store', ...init });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { url, status: res.status, location: res.headers.get('location'), json, text };
  } catch (error) {
    return { url, status: 0, location: null, json: null, text: error instanceof Error ? error.message : 'fetch failed' };
  }
}

function assert(name, ok, detail) {
  const mark = ok ? 'PASS' : 'FAIL';
  console.log(`${mark}  ${name}${detail ? ` — ${detail}` : ''}`);
  return ok;
}

const results = [];

const live = await probe('/api/health/live');
results.push(assert('health live', live.status === 200, String(live.status)));

const list = await probe('/api/portal/domains/');
results.push(assert(
  'unauthenticated domain list is 401',
  list.status === 401,
  `${list.status}${list.json?.error ? ` ${list.json.error}` : ''}`,
));
results.push(assert(
  'unauthenticated list does not leak registrar secrets',
  !/domains_api_key|auth_code|SERVICE_ROLE/i.test(list.text),
));

const lock = await probe('/api/portal/domains/', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ action: 'lock', serviceId: '00000000-0000-0000-0000-000000000000' }),
});
results.push(assert('unauthenticated lock is 401', lock.status === 401, String(lock.status)));

const renew = await probe('/api/portal/domains/', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ action: 'retry-renewal', serviceId: '00000000-0000-0000-0000-000000000000', years: 1 }),
});
results.push(assert('unauthenticated renew retry is 401', renew.status === 401, String(renew.status)));

const transfer = await probe('/api/portal/domains/', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ action: 'transfer-request', domain: 'example.com', authCode: 'abcdef' }),
});
results.push(assert('unauthenticated transfer request is 401', transfer.status === 401, String(transfer.status)));

const pages = [
  '/portal/domains',
  '/portal/domains/records',
  '/portal/domains/events',
  '/portal/domains/settings',
  '/portal/domains/zone/overview',
  '/portal/domains/zone/dns',
];
for (const path of pages) {
  const page = await probe(path);
  const redirected = page.status === 307 || page.status === 302 || page.status === 303;
  const toLogin = String(page.location || '').includes('/portal/login');
  results.push(assert(
    `${path} requires a session`,
    page.status === 401 || (redirected && toLogin),
    `${page.status}${page.location ? ` -> ${page.location}` : ''}`,
  ));
}

const failed = results.filter((ok) => !ok).length;
console.log(failed ? `\n${failed} probe(s) failed` : '\nAll domain lifecycle probes passed');
process.exit(failed ? 1 : 0);
