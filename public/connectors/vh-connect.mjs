#!/usr/bin/env node
// VaultHost connector. Requires Node.js 18 or newer.
//   tunnel   Publish local services through a private tunnel.
//   connect  Reach a tunnel's services from this machine.
//   gateway  Protect a web application with Zero Trust access.
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import crypto from 'node:crypto';

const VERSION = '1.0.0';
const [mode, ...rest] = process.argv.slice(2);
const args = {};
for (let i = 0; i < rest.length; i += 1) {
  if (!rest[i].startsWith('--')) continue;
  const key = rest[i].slice(2);
  const next = rest[i + 1];
  if (next === undefined || next.startsWith('--')) args[key] = 'true';
  else {
    args[key] = next;
    i += 1;
  }
}
const opt = (key, fallback = '') => args[key] || process.env[`VH_${key.toUpperCase().replace(/-/g, '_')}`] || fallback;
const API = opt('api', 'https://www.elsxglobal.com').replace(/\/+$/, '');
const log = (...m) => console.log(new Date().toISOString(), ...m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const info = { version: VERSION, hostname: os.hostname(), platform: `${os.platform()}-${os.arch()}` };

function need(key) {
  const v = opt(key);
  if (!v) {
    console.error(`Missing --${key}`);
    process.exit(2);
  }
  return v;
}

async function call(path, headers, body, timeout = 35000) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(json?.error?.message || json?.error || `HTTP ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return json.data;
}

function link(headers) {
  let outbox = [];
  let sending = false;
  const sockets = new Map();
  const flush = async () => {
    if (sending) return;
    sending = true;
    while (outbox.length) {
      const batch = [];
      let size = 0;
      while (outbox.length && batch.length < 256 && size < 1_000_000) {
        const f = outbox.shift();
        size += (f.d?.length || 0) + 64;
        batch.push(f);
      }
      try {
        await call('/api/tunnel-relay', headers, { op: 'send', frames: batch });
      } catch (e) {
        log('send failed:', e.message);
        for (const s of sockets.values()) s.destroy();
        sockets.clear();
        outbox = [];
      }
    }
    sending = false;
    for (const s of sockets.values()) s.resume();
  };
  const send = (f) => {
    outbox.push(f);
    if (outbox.length > 64) for (const s of sockets.values()) s.pause();
    void flush();
  };
  const bind = (id, sock) => {
    sockets.set(id, sock);
    sock.on('data', (chunk) => {
      for (let o = 0; o < chunk.length; o += 65536) send({ t: 'data', s: id, d: chunk.subarray(o, o + 65536).toString('base64') });
    });
    sock.on('error', () => undefined);
    sock.on('close', () => {
      if (sockets.delete(id)) send({ t: 'close', s: id });
    });
  };
  const handle = (f) => {
    const sock = sockets.get(f.s);
    if (!sock) return;
    if (f.t === 'data') sock.write(Buffer.from(f.d, 'base64'));
    if (f.t === 'close') {
      sockets.delete(f.s);
      sock.end();
    }
  };
  const reset = () => {
    for (const s of sockets.values()) s.destroy();
    sockets.clear();
  };
  return { send, bind, handle, reset };
}

async function poll(headers, onData, l) {
  let delay = 1000;
  for (;;) {
    try {
      const data = await call('/api/tunnel-relay', headers, { op: 'recv', info });
      delay = 1000;
      onData(data);
    } catch (e) {
      l.reset();
      if ([401, 403, 409].includes(e.status)) {
        console.error(e.message);
        process.exit(1);
      }
      log(`relay unavailable (${e.message}); retrying in ${delay / 1000}s`);
      await sleep(delay);
      delay = Math.min(delay * 2, 30000);
    }
  }
}

async function tunnel() {
  const headers = { authorization: `Bearer ${need('token')}`, 'x-vh-tunnel': need('tunnel'), 'x-vh-peer': crypto.randomBytes(12).toString('hex'), 'x-vh-side': 'origin' };
  const l = link(headers);
  let routes = new Map();
  const setRoutes = (list) => {
    if (list) routes = new Map(list.map((r) => [r.name, r]));
  };
  for (;;) {
    try {
      const hello = await call('/api/tunnel-relay', headers, { op: 'hello', info });
      setRoutes(hello.routes);
      log(`tunnel ${hello.name} online`);
      for (const r of hello.routes) log(`  ${r.name} -> ${r.host}:${r.port}`);
      break;
    } catch (e) {
      if (e.status === 401 || e.status === 400) {
        console.error(e.message);
        process.exit(1);
      }
      log(`waiting: ${e.message}`);
      await sleep(5000);
    }
  }
  await poll(headers, (data) => {
    setRoutes(data.routes);
    for (const f of data.frames || []) {
      if (f.t !== 'open') {
        l.handle(f);
        continue;
      }
      const r = routes.get(f.r);
      if (!r) {
        l.send({ t: 'close', s: f.s });
        continue;
      }
      l.bind(f.s, net.connect({ host: r.host, port: r.port }));
    }
  }, l);
}

async function connect() {
  const headers = { 'x-vh-tunnel': need('tunnel'), 'x-vh-peer': crypto.randomBytes(12).toString('hex'), 'x-vh-side': 'client' };
  if (opt('key')) headers['x-vh-client-key'] = opt('key');
  if (opt('session')) headers['x-vh-session'] = opt('session');
  if (opt('client-id')) {
    headers['x-vh-client-id'] = opt('client-id');
    headers['x-vh-client-secret'] = need('client-secret');
  }
  const hello = await call('/api/tunnel-relay', headers, { op: 'hello' }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
  const l = link(headers);
  const only = opt('route');
  const chosen = hello.routes.filter((r) => !only || r.name === only);
  if (!chosen.length) {
    console.error('No matching route on this tunnel.');
    process.exit(2);
  }
  const bindHost = opt('bind', '127.0.0.1');
  for (const r of chosen) {
    const port = Number(only && opt('port') ? opt('port') : r.port);
    const server = net.createServer((sock) => {
      const id = crypto.randomBytes(12).toString('hex');
      l.send({ t: 'open', s: id, r: r.name });
      l.bind(id, sock);
    });
    server.on('error', (e) => log(`cannot listen on ${bindHost}:${port} (${e.code}). Use --route ${r.name} --port <other>`));
    server.listen(port, bindHost, () => log(`${r.name} available at ${bindHost}:${port}`));
  }
  if (!hello.online) log('the tunnel connector is offline; connections work once it starts');
  await poll(headers, (data) => (data.frames || []).forEach(l.handle), l);
}

function ipv4(ip) {
  const p = ip.split('.');
  return p.length === 4 && p.every((x) => /^\d{1,3}$/.test(x)) ? p.reduce((n, x) => n * 256 + Number(x), 0) : null;
}
function ipIn(ip, ranges) {
  return ranges.some((range) => {
    const [base, bits] = range.split('/');
    if (bits === undefined) return base === ip;
    const a = ipv4(ip);
    const b = ipv4(base);
    if (a === null || b === null) return false;
    const size = 2 ** (32 - Number(bits));
    return Math.floor(a / size) === Math.floor(b / size);
  });
}
function ruleHit(m, r) {
  if (m.ips.length && !ipIn(r.ip, m.ips)) return false;
  if (m.paths.length && !m.paths.some((p) => r.path.startsWith(p))) return false;
  if (m.methods.length && !m.methods.includes(r.method)) return false;
  if (m.userAgents.length && !m.userAgents.some((u) => r.ua.toLowerCase().includes(u))) return false;
  return true;
}
function cookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
function page(res, status, title, text) {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>${title}</title><body style="font-family:system-ui;background:#0b0d12;color:#e6e8ee;display:grid;place-items:center;min-height:90vh"><main style="max-width:420px;text-align:center"><h1>${title}</h1><p>${text}</p></main>`);
}

async function gateway() {
  const headers = { authorization: `Bearer ${need('token')}` };
  const api = (body) => call('/api/access/gateway', headers, body, 10000);
  let cfg = null;
  let events = [];
  const counts = { requests: 0, blocked: 0 };
  const refresh = async () => {
    const batch = events;
    events = [];
    cfg = await api({ action: 'config', info: { ...info, ...counts }, events: batch });
  };
  await refresh().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
  setInterval(() => refresh().catch((e) => log('config refresh failed:', e.message)), 15000);

  const trustProxy = opt('trust-proxy') === 'true';
  const decisions = new Map();
  const buckets = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of decisions) if (v.until < now) decisions.delete(k);
    for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  }, 30000).unref();

  const ipOf = (req) => {
    const fwd = trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() : '';
    return (fwd || req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  };
  const cookie = (name, value, age) =>
    `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${cfg.app.publicUrl.startsWith('https:') ? '; Secure' : ''}`;

  const decide = async (req, ip) => {
    const c = cookies(req.headers.cookie);
    const input = { action: 'check', ip, session: c.vh_access || '', clientId: String(req.headers['x-vh-client-id'] || ''), clientSecret: String(req.headers['x-vh-client-secret'] || '') };
    const key = crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const hit = decisions.get(key);
    if (hit && hit.until > Date.now()) return hit.value;
    const value = await api(input);
    if (decisions.size > 10000) decisions.clear();
    decisions.set(key, { value, until: Date.now() + 10000 });
    return value;
  };

  const upstreamHeaders = (req, ip, who) => {
    const h = { ...req.headers };
    for (const k of Object.keys(h)) if (k.startsWith('x-vh-')) delete h[k];
    const rest = (req.headers.cookie || '').split(';').map((s) => s.trim()).filter((s) => s && !s.startsWith('vh_access=') && !s.startsWith('vh_state='));
    if (rest.length) h.cookie = rest.join('; ');
    else delete h.cookie;
    h['x-forwarded-for'] = ip;
    h['x-forwarded-proto'] = cfg.app.publicUrl.startsWith('https:') ? 'https' : 'http';
    h['x-forwarded-host'] = req.headers.host || '';
    if (who?.email) h['x-vh-user-email'] = who.email;
    if (who?.service) h['x-vh-service'] = who.service;
    return h;
  };

  const gate = async (req, ip, path) => {
    const r = { ip, path, method: req.method || 'GET', ua: String(req.headers['user-agent'] || '') };
    for (const rule of cfg.rules) {
      if (!ruleHit(rule.match, r)) continue;
      if (rule.action === 'allow') break;
      if (rule.action === 'block') return { status: 403, detail: `Blocked by ${rule.name}` };
      const k = `${rule.name}:${ip}`;
      const now = Date.now();
      let b = buckets.get(k);
      if (!b || b.reset < now) buckets.set(k, (b = { n: 0, reset: now + 60000 }));
      b.n += 1;
      if (b.n > rule.limitPerMinute) return { status: 429, detail: `Rate limited by ${rule.name}` };
    }
    if (!cfg.app.enabled) return { status: 503, detail: 'Application disabled' };
    const prefix = cfg.app.pathPrefix.toLowerCase().replace(/\/+$/, '');
    let decoded = path;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      decoded = '';
    }
    const clean = decoded.replace(/\\/g, '/').replace(/\/{2,}/g, '/').toLowerCase();
    const outside = prefix && decoded && !clean.includes('..') && !clean.includes(';') && !clean.startsWith(prefix);
    if (outside) return { who: null };
    const who = await decide(req, ip);
    return who.allowed ? { who } : { denied: who };
  };

  const server = http.createServer(async (req, res) => {
    counts.requests += 1;
    const ip = ipOf(req);
    let url;
    try {
      url = new URL(req.url || '/', 'http://local');
      if (!(req.url || '/').startsWith('/')) throw new Error('bad target');
    } catch {
      res.writeHead(400);
      return res.end();
    }
    const c = cookies(req.headers.cookie);
    try {
      if (url.pathname === '/__vh/callback') {
        const state = url.searchParams.get('state') || '';
        if (!c.vh_state || c.vh_state.split('.')[0] !== state) return page(res, 400, 'Sign-in expired', 'Open the application again to sign in.');
        const s = await api({ action: 'exchange', code: url.searchParams.get('code') || '', state, ip, userAgent: String(req.headers['user-agent'] || '') });
        let back = Buffer.from(c.vh_state.split('.')[1] || '', 'base64url').toString() || '/';
        if (!back.startsWith('/') || back.startsWith('//') || /[\\\u0000-\u001f]/.test(back)) back = '/';
        res.writeHead(302, { location: back, 'set-cookie': [cookie('vh_access', s.session, s.maxAge), cookie('vh_state', '', 0)], 'cache-control': 'no-store' });
        return res.end();
      }
      if (url.pathname === '/__vh/logout') {
        if (c.vh_access) await api({ action: 'logout', session: c.vh_access }).catch(() => undefined);
        decisions.clear();
        res.setHeader('set-cookie', cookie('vh_access', '', 0));
        return page(res, 200, 'Signed out', 'You can close this tab.');
      }
      const g = await gate(req, ip, url.pathname);
      if (g.status) {
        counts.blocked += 1;
        if (events.length < 50) events.push({ ip, detail: `${g.detail}: ${url.pathname}` });
        return page(res, g.status, g.status === 429 ? 'Too many requests' : 'Request blocked', 'This request was stopped by the application gateway.');
      }
      if (g.denied) {
        if (req.headers['x-vh-client-id'] || !String(req.headers.accept || '').includes('text/html')) {
          res.writeHead(403, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({ error: g.denied.reason }));
        }
        if (g.denied.email) return page(res, 403, 'Access denied', 'Your account no longer has access. <a style="color:#7cc4ff" href="/__vh/logout">Sign out</a>');
        const state = crypto.randomBytes(18).toString('base64url');
        const back = Buffer.from((req.url || '/').slice(0, 1000)).toString('base64url');
        res.writeHead(302, { location: `${API}/access-login?app=${cfg.app.id}&state=${state}`, 'set-cookie': cookie('vh_state', `${state}.${back}`, 900), 'cache-control': 'no-store' });
        return res.end();
      }
      const origin = new URL(cfg.app.originUrl);
      const client = origin.protocol === 'https:' ? https : http;
      const base = origin.pathname === '/' ? '' : origin.pathname;
      const up = client.request({ protocol: origin.protocol, hostname: origin.hostname, port: origin.port, method: req.method, path: `${base}${req.url}`, headers: upstreamHeaders(req, ip, g.who) }, (r) => {
        res.writeHead(r.statusCode || 502, r.headers);
        r.pipe(res);
      });
      up.on('error', () => {
        if (!res.headersSent) page(res, 502, 'Application unavailable', 'The gateway could not reach the application.');
        else res.destroy();
      });
      req.pipe(up);
    } catch (e) {
      log('request failed:', e.message);
      if (!res.headersSent) page(res, 503, 'Access check unavailable', 'Try again in a moment.');
      else res.destroy();
    }
  });

  server.on('upgrade', async (req, socket, head) => {
    socket.on('error', () => undefined);
    try {
      const ip = ipOf(req);
      if (!(req.url || '').startsWith('/')) return socket.destroy();
      const url = new URL(req.url, 'http://local');
      const g = await gate(req, ip, url.pathname);
      if (g.status || g.denied) return socket.destroy();
      const origin = new URL(cfg.app.originUrl);
      const client = origin.protocol === 'https:' ? https : http;
      const base = origin.pathname === '/' ? '' : origin.pathname;
      const up = client.request({ protocol: origin.protocol, hostname: origin.hostname, port: origin.port, method: req.method, path: `${base}${req.url}`, headers: upstreamHeaders(req, ip, g.who) });
      up.on('upgrade', (r, peer, peerHead) => {
        const lines = [`HTTP/1.1 ${r.statusCode} ${r.statusMessage}`];
        for (let i = 0; i < r.rawHeaders.length; i += 2) lines.push(`${r.rawHeaders[i]}: ${r.rawHeaders[i + 1]}`);
        socket.write(`${lines.join('\r\n')}\r\n\r\n`);
        if (peerHead.length) socket.write(peerHead);
        if (head.length) peer.write(head);
        peer.on('error', () => socket.destroy());
        socket.on('close', () => peer.destroy());
        peer.pipe(socket).pipe(peer);
      });
      up.on('response', () => socket.destroy());
      up.on('error', () => socket.destroy());
      up.end();
    } catch {
      socket.destroy();
    }
  });

  const port = Number(opt('port', '8787'));
  const bindHost = opt('bind', '127.0.0.1');
  server.listen(port, bindHost, () => log(`protecting ${cfg.app.name} on ${bindHost}:${port} -> ${cfg.app.originUrl}`));
}

const modes = { tunnel, connect, gateway };
if (!modes[mode]) {
  console.log(`VaultHost connector ${VERSION}
  tunnel   --tunnel <id> --token <token>
  connect  --tunnel <id> (--key <key> | --session <session> | --client-id <id> --client-secret <secret>) [--route <name> --port <port>]
  gateway  --token <token> [--port 8787] [--bind 127.0.0.1] [--trust-proxy]`);
  process.exit(mode ? 2 : 0);
}
modes[mode]().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
