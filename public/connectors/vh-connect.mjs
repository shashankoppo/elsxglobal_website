#!/usr/bin/env node
// VaultHost connector. Requires Node.js 18 or newer.
//   tunnel   Publish local services through a private tunnel.
//   connect  Reach a tunnel's services from this machine.
//   gateway  Protect a web application with Zero Trust access.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import dgram from 'node:dgram';
import os from 'node:os';
import crypto from 'node:crypto';

const VERSION = '2.2.1';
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
const configPath = args.config || process.env.VH_CONFIG || '';
if (configPath) {
  const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  for (const [key, value] of Object.entries(cfg || {})) {
    if (args[key] === undefined && value != null) args[key] = String(value);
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

function originHost(host) {
  const mapped = opt('origin-host');
  const loopback = host === '127.0.0.1' || host === 'localhost' || host === '::1';
  return mapped && loopback ? mapped : host;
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
    for (const s of sockets.values()) if (!s.udp && typeof s.resume === 'function') s.resume();
  };
  const send = (f) => {
    outbox.push(f);
    if (outbox.length > 64) for (const s of sockets.values()) if (!s.udp && typeof s.pause === 'function') s.pause();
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
  const bindUdp = (id, write, close) => {
    sockets.set(id, { udp: true, write, end: close, destroy: close });
  };
  const handle = (f) => {
    const sock = sockets.get(f.s);
    if (!sock) return;
    if (f.t === 'data') sock.write(Buffer.from(f.d, 'base64'));
    if (f.t === 'close') {
      sockets.delete(f.s);
      if (sock.udp) sock.end();
      else sock.end();
    }
  };
  const reset = () => {
    for (const s of sockets.values()) s.destroy();
    sockets.clear();
  };
  return { send, bind, bindUdp, handle, reset };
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

function originHeaders() {
  const headers = { authorization: `Bearer ${need('token')}`, 'x-vh-peer': crypto.randomBytes(12).toString('hex'), 'x-vh-side': 'origin' };
  const tunnel = opt('tunnel');
  if (tunnel) headers['x-vh-tunnel'] = tunnel;
  return headers;
}

function bindOriginTunnel(headers, id) {
  if (id) headers['x-vh-tunnel'] = id;
  if (!headers['x-vh-tunnel']) {
    console.error('Missing --tunnel');
    process.exit(2);
  }
}

async function status() {
  const headers = originHeaders();
  const probe = await call('/api/tunnel-relay', headers, { op: 'probe', info }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
  bindOriginTunnel(headers, probe.id);
  const health = probe.paused ? 'Paused' : probe.online ? 'Healthy' : 'Down';
  console.log(`tunnel ${probe.name} ${health}`);
  console.log(`replicas ${probe.replicas || 0}`);
  for (const r of probe.routes || []) console.log(`  ${r.name} -> ${r.host}:${r.port}${r.hostname ? ` hostname ${r.hostname}` : ''}${r.path ? ` path ${r.path}` : ''}`);
}

function tcpOpen(host, port) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: originHost(host), port });
    const done = (ok) => {
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(1500, () => done(false));
    sock.on('connect', () => done(true));
    sock.on('error', () => done(false));
  });
}

async function logOriginHealth(list) {
  for (const r of list || []) {
    const label = `  ${r.name} -> ${r.host}:${r.port}${r.hostname ? ` hostname ${r.hostname}` : ''}${r.path ? ` path ${r.path}` : ''}`;
    if (r.protocol === 'udp') {
      log(`${label} udp`);
      continue;
    }
    const ok = await tcpOpen(r.host, r.port);
    log(`${label} ${ok ? 'reachable' : 'not reachable'}`);
  }
}

function openOrigin(l, stream, route) {
  if ((route.protocol || 'tcp') === 'udp') {
    const sock = dgram.createSocket('udp4');
    sock.on('message', (msg) => l.send({ t: 'data', s: stream, d: msg.toString('base64') }));
    sock.on('error', () => l.send({ t: 'close', s: stream }));
    sock.bind(0, () => undefined);
    l.bindUdp(stream, (buf) => sock.send(buf, route.port, originHost(route.host)), () => sock.close());
    return;
  }
  l.bind(stream, net.connect({ host: originHost(route.host), port: route.port }));
}

async function tunnel() {
  const headers = originHeaders();
  const l = link(headers);
  let routes = new Map();
  const setRoutes = (list) => {
    if (list) routes = new Map(list.map((r) => [r.name, r]));
  };
  for (;;) {
    try {
      const hello = await call('/api/tunnel-relay', headers, { op: 'hello', info });
      bindOriginTunnel(headers, hello.id);
      setRoutes(hello.routes);
      log(`tunnel ${hello.name} online`);
      await logOriginHealth(hello.routes);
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
      openOrigin(l, f.s, r);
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
    if ((r.protocol || hello.protocol) === 'udp') {
      const server = dgram.createSocket('udp4');
      const peers = new Map();
      server.on('message', (msg, rinfo) => {
        const key = `${rinfo.address}:${rinfo.port}`;
        let id = peers.get(key);
        if (!id) {
          id = crypto.randomBytes(12).toString('hex');
          peers.set(key, id);
          l.send({ t: 'open', s: id, r: r.name });
          l.bindUdp(id, (buf) => server.send(buf, rinfo.port, rinfo.address), () => peers.delete(key));
        }
        l.send({ t: 'data', s: id, d: msg.toString('base64') });
      });
      server.on('error', (e) => log(`cannot listen on ${bindHost}:${port} (${e.code}). Use --route ${r.name} --port <other>`));
      server.bind(port, bindHost, () => log(`${r.name} available at udp://${bindHost}:${port}`));
      continue;
    }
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
function ipv6(ip) {
  if (!ip.includes(':')) return null;
  const [l, r] = ip.split('::');
  const a = l ? l.split(':') : [];
  const b = r ? r.split(':') : [];
  const g = r === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return g.length === 8 ? g.map((x) => parseInt(x, 16)) : null;
}
function ipIn(ip, ranges) {
  return ranges.some((range) => {
    const [base, bits] = range.split('/');
    if (bits === undefined) return base === ip;
    const a = ipv4(ip);
    const b = ipv4(base);
    if (a !== null && b !== null) {
      const size = 2 ** (32 - Number(bits));
      return Math.floor(a / size) === Math.floor(b / size);
    }
    const x = ipv6(ip);
    const y = ipv6(base);
    if (!x || !y) return false;
    for (let i = 0, left = Number(bits); i < 8 && left > 0; i += 1, left -= 16) {
      const mask = left >= 16 ? 0xffff : (0xffff << (16 - left)) & 0xffff;
      if ((x[i] & mask) !== (y[i] & mask)) return false;
    }
    return true;
  });
}
function ruleHit(m, r) {
  if (m.ips.length && !ipIn(r.ip, m.ips)) return false;
  if (m.paths.length && !m.paths.some((p) => r.path.startsWith(p))) return false;
  if (m.methods.length && !m.methods.includes(r.method)) return false;
  if (m.userAgents.length && !m.userAgents.some((u) => r.ua.toLowerCase().includes(u))) return false;
  if (m.countries?.length && !m.countries.includes(r.country)) return false;
  return true;
}

const WAF_RULES = [
  ['Path traversal', /(\.\.[/\\])|(%00)|(\/etc\/passwd)/i],
  ['SQL injection', /\bunion\s+(all\s+)?select\b|\b(or|and)\s+'?1'?\s*=\s*'?1\b|;\s*drop\s+table\b|\bsleep\(\s*\d+\s*\)/i],
  ['Cross-site scripting', /<\s*script\b|javascript\s*:|\bon(error|load)\s*=/i],
  ['Command injection', /[;|&]\s*(cat|wget|curl|bash|nc)\s+[/-]|\$\{jndi:/i],
  ['Sensitive file probe', /\/\.(env|git|aws|ssh|htpasswd)(\/|$)/i],
];
function wafScan(target, ua) {
  let text = target;
  for (let i = 0; i < 2; i += 1) {
    try {
      text = decodeURIComponent(text.replace(/\+/g, ' '));
    } catch {
      break;
    }
  }
  const sample = `${text.slice(0, 8000)} ${ua.slice(0, 500)}`;
  return WAF_RULES.find(([, re]) => re.test(sample))?.[0] || '';
}

function luhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}
const DLP = {
  card: [/\b(?:\d[ -]?){12,18}\d\b/g, (m) => {
    const d = m.replace(/\D/g, '');
    return /^(4|5[1-5]|2[2-7]|3[47]|6)/.test(d) && d.length >= 13 && d.length <= 19 && luhn(d);
  }],
  private_key: [/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g],
  cloud_key: [/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{36}\b|\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g],
  aadhaar: [/\b[2-9]\d{3} \d{4} \d{4}\b/g],
  pan: [/\b[A-Z]{3}[PCHFATBLJG][A-Z]\d{4}[A-Z]\b/g],
};
function dlpScan(text, kinds, redact) {
  const found = new Set();
  let out = text;
  for (const kind of kinds) {
    const rule = DLP[kind];
    if (!rule) continue;
    out = out.replace(rule[0], (m) => {
      if (rule[1] && !rule[1](m)) return m;
      found.add(kind);
      return redact ? '[REDACTED]' : m;
    });
  }
  return { found: [...found], text: out };
}

function cookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function page(res, status, title, text) {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>${title}</title><body style="font-family:system-ui;background:#0b0d12;color:#e6e8ee;display:grid;place-items:center;min-height:90vh"><main style="max-width:420px;text-align:center"><h1>${title}</h1><p>${text}</p></main>`);
}

async function gateway() {
  const headers = { authorization: `Bearer ${need('token')}` };
  const api = (body) => call('/api/access/gateway', headers, body, 10000);
  let cfg = null;
  let events = [];
  const counts = { requests: 0, blocked: 0, waf: 0, dlp: 0, errors: 0, latencyMs: 0 };
  const record = (e) => {
    if (events.length < 50) events.push(e);
  };
  const refresh = async () => {
    const batch = events;
    events = [];
    cfg = await api({ action: 'config', info: { ...info, ...counts }, events: batch });
    cfg.config ||= {};
  };
  await refresh().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
  setInterval(() => refresh().catch((e) => log('config refresh failed:', e.message)), 15000);

  const trustProxy = opt('trust-proxy') === 'true';
  const countryHeader = opt('country-header').toLowerCase();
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
  const countryOf = (req) => {
    const v = countryHeader ? String(req.headers[countryHeader] || '').toUpperCase() : '';
    return /^[A-Z]{2}$/.test(v) && v !== 'XX' ? v : '';
  };
  const cookie = (name, value, age) => {
    const site = name === 'vh_access' && cfg.config.sameSite === 'Strict' ? 'Strict' : 'Lax';
    return `${name}=${value}; Path=/; HttpOnly; SameSite=${site}; Max-Age=${age}${cfg.app.publicUrl.startsWith('https:') ? '; Secure' : ''}`;
  };

  const decide = async (req, ip) => {
    const c = cookies(req.headers.cookie);
    const input = {
      action: 'check',
      ip,
      session: c.vh_access || '',
      clientId: String(req.headers['x-vh-client-id'] || ''),
      clientSecret: String(req.headers['x-vh-client-secret'] || ''),
      userAgent: String(req.headers['user-agent'] || ''),
      country: countryOf(req),
      assertion: true,
    };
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
    Object.assign(h, cfg.config.requestHeaders || {});
    if (cfg.config.hostHeader) h.host = cfg.config.hostHeader;
    h['x-forwarded-for'] = ip;
    h['x-forwarded-proto'] = cfg.app.publicUrl.startsWith('https:') ? 'https' : 'http';
    h['x-forwarded-host'] = req.headers.host || '';
    if (who?.email) h['x-vh-user-email'] = who.email;
    if (who?.service) h['x-vh-service'] = who.service;
    if (who?.assertion) h['x-vh-jwt-assertion'] = who.assertion;
    return h;
  };

  const gate = async (req, ip, path) => {
    const conf = cfg.config;
    const r = { ip, path, method: req.method || 'GET', ua: String(req.headers['user-agent'] || ''), country: countryOf(req) };
    let trusted = false;
    for (const rule of cfg.rules) {
      if (!ruleHit(rule.match, r)) continue;
      if (rule.action === 'allow') {
        trusted = true;
        break;
      }
      if (rule.action === 'log') {
        record({ ip, outcome: 'info', detail: `Matched ${rule.name}: ${path}` });
        continue;
      }
      if (rule.action === 'block') return { status: 403, detail: `Blocked by ${rule.name}` };
      const k = `${rule.name}:${ip}`;
      const now = Date.now();
      let b = buckets.get(k);
      if (!b || b.reset < now) buckets.set(k, (b = { n: 0, reset: now + 60000 }));
      b.n += 1;
      if (b.n > rule.limitPerMinute) return { status: 429, detail: `Rate limited by ${rule.name}` };
    }
    if (!cfg.app.enabled) return { status: 503, detail: 'Application disabled' };
    if (conf.maintenance) return { status: 503, maintenance: true };
    if (!trusted && conf.waf && conf.waf !== 'off') {
      const hit = wafScan(req.url || '/', r.ua);
      if (hit) {
        counts.waf += 1;
        if (conf.waf === 'block') return { status: 403, kind: 'security', detail: `Firewall blocked ${hit}` };
        record({ ip, kind: 'security', outcome: 'info', detail: `Firewall detected ${hit}: ${path}` });
      }
    }
    if (conf.maxBodyMb && Number(req.headers['content-length'] || 0) > conf.maxBodyMb * 1048576) return { status: 413, detail: 'Request body too large' };
    const prefix = cfg.app.pathPrefix.toLowerCase().replace(/\/+$/, '');
    let decoded = path;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      decoded = '';
    }
    const clean = decoded.replace(/\\/g, '/').replace(/\/{2,}/g, '/').toLowerCase();
    const safe = decoded && !clean.includes('..') && !clean.includes(';');
    if (safe && prefix && !clean.startsWith(prefix)) return { who: null };
    if (safe && (conf.publicPaths || []).some((p) => {
      const pub = p.toLowerCase();
      return clean === pub || clean.startsWith(pub.endsWith('/') ? pub : `${pub}/`);
    })) return { who: null };
    const who = await decide(req, ip);
    return who.allowed ? { who } : { denied: who };
  };

  const corsHeaders = (req) => {
    const origin = String(req.headers.origin || '');
    if (!origin || !(cfg.config.corsOrigins || []).includes(origin)) return {};
    return { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', vary: 'Origin' };
  };

  const server = http.createServer(async (req, res) => {
    counts.requests += 1;
    const started = Date.now();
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
    const conf = cfg.config;
    try {
      if (url.pathname === '/__vh/callback') {
        const state = url.searchParams.get('state') || '';
        if (!c.vh_state || c.vh_state.split('.')[0] !== state) return page(res, 400, 'Sign-in expired', 'Open the application again to sign in.');
        const s = await api({ action: 'exchange', code: url.searchParams.get('code') || '', state, ip, userAgent: String(req.headers['user-agent'] || '') });
        let back = Buffer.from(c.vh_state.split('.')[1] || '', 'base64url').toString() || '/';
        if (!back.startsWith('/') || back.startsWith('//') || /[\\\u0000-\u001f]/.test(back)) back = '/';
        const set = [cookie('vh_access', s.session, s.maxAge), cookie('vh_state', '', 0)];
        if (conf.sameSite === 'Strict') {
          // A same-site navigation lets the browser send the new Strict cookie.
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'set-cookie': set, 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'" });
          return res.end(`<!doctype html><meta http-equiv="refresh" content="0;url=${esc(back)}"><a href="${esc(back)}">Continue</a>`);
        }
        res.writeHead(302, { location: back, 'set-cookie': set, 'cache-control': 'no-store' });
        return res.end();
      }
      if (url.pathname === '/__vh/logout') {
        if (c.vh_access) await api({ action: 'logout', session: c.vh_access }).catch(() => undefined);
        decisions.clear();
        res.setHeader('set-cookie', cookie('vh_access', '', 0));
        return page(res, 200, 'Signed out', 'You can close this tab.');
      }
      if (url.pathname === '/__vh/whoami') {
        const who = await decide(req, ip);
        res.writeHead(who.allowed ? 200 : 401, { 'content-type': 'application/json', 'cache-control': 'no-store' });
        return res.end(JSON.stringify({ allowed: who.allowed, email: who.email || null, service: who.service || null }));
      }
      const cors = corsHeaders(req);
      if (req.method === 'OPTIONS' && cors['access-control-allow-origin'] && req.headers['access-control-request-method']) {
        res.writeHead(204, { ...cors, 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': String(req.headers['access-control-request-headers'] || 'content-type,authorization'), 'access-control-max-age': '600' });
        return res.end();
      }
      const g = await gate(req, ip, url.pathname);
      if (g.maintenance) return page(res, 503, 'Under maintenance', esc(conf.maintenanceMessage || 'This application is temporarily unavailable.'));
      if (g.status) {
        counts.blocked += 1;
        record({ ip, kind: g.kind, detail: `${g.detail}: ${url.pathname}` });
        return page(res, g.status, g.status === 429 ? 'Too many requests' : 'Request blocked', 'This request was stopped by the application gateway.');
      }
      if (g.denied) {
        if (req.headers['x-vh-client-id'] || !String(req.headers.accept || '').includes('text/html')) {
          res.writeHead(403, { 'content-type': 'application/json', ...cors });
          return res.end(JSON.stringify({ error: g.denied.reason }));
        }
        if (g.denied.email) return page(res, 403, 'Access denied', 'Your account no longer has access. <a style="color:#7cc4ff" href="/__vh/logout">Sign out</a>');
        const state = crypto.randomBytes(18).toString('base64url');
        const back = Buffer.from((req.url || '/').slice(0, 1000)).toString('base64url');
        res.writeHead(302, { location: `${API}/access-login?app=${cfg.app.id}&state=${state}`, 'set-cookie': cookie('vh_state', `${state}.${back}`, 900), 'cache-control': 'no-store' });
        return res.end();
      }
      const actor = g.who?.email || g.who?.service || '';
      if (conf.accessLog && (req.method !== 'GET' || String(req.headers.accept || '').includes('text/html'))) {
        record({ ip, actor, kind: 'request', outcome: 'allowed', detail: `${req.method} ${url.pathname}` });
      }
      const origin = new URL(cfg.app.originUrl);
      const client = origin.protocol === 'https:' ? https : http;
      const base = origin.pathname === '/' ? '' : origin.pathname;
      const upHeaders = upstreamHeaders(req, ip, g.who);
      const scan = conf.dlp && conf.dlp !== 'off' && conf.dlpKinds?.length;
      if (scan) delete upHeaders['accept-encoding'];
      const up = client.request({ protocol: origin.protocol, hostname: origin.hostname, port: origin.port, method: req.method, path: `${base}${req.url}`, headers: upHeaders }, (r) => {
        counts.latencyMs = Math.round(counts.latencyMs ? counts.latencyMs * 0.9 + (Date.now() - started) * 0.1 : Date.now() - started);
        const out = { ...r.headers, ...cors };
        if (conf.securityHeaders) {
          out['x-content-type-options'] ||= 'nosniff';
          out['referrer-policy'] ||= 'strict-origin-when-cross-origin';
          out['x-frame-options'] ||= 'SAMEORIGIN';
          if (cfg.app.publicUrl.startsWith('https:')) out['strict-transport-security'] ||= 'max-age=31536000';
          delete out['x-powered-by'];
        }
        const type = String(r.headers['content-type'] || '');
        const scannable = scan && req.method !== 'HEAD' && !r.headers['content-encoding'] && /text\/(?!event-stream)|json|xml|csv|javascript/i.test(type);
        if (!scannable) {
          res.writeHead(r.statusCode || 502, out);
          return r.pipe(res);
        }
        const chunks = [];
        let size = 0;
        r.on('data', (chunk) => {
          size += chunk.length;
          if (size > 5 * 1048576) {
            r.destroy();
            if (!res.headersSent) page(res, 502, 'Response too large', 'This response is too large for data protection scanning.');
            return;
          }
          chunks.push(chunk);
        });
        r.on('end', () => {
          if (res.headersSent) return;
          const result = dlpScan(Buffer.concat(chunks).toString('utf8'), conf.dlpKinds, conf.dlp === 'redact');
          if (result.found.length) {
            counts.dlp += 1;
            record({ ip, actor, kind: 'security', outcome: conf.dlp === 'log' ? 'info' : 'denied', detail: `Sensitive data (${result.found.join(', ')}) in ${url.pathname}` });
            if (conf.dlp === 'block') return page(res, 403, 'Response withheld', 'This response contains protected data.');
          }
          const body = result.found.length && conf.dlp === 'redact' ? Buffer.from(result.text) : Buffer.concat(chunks);
          delete out['transfer-encoding'];
          out['content-length'] = String(body.length);
          res.writeHead(r.statusCode || 502, out);
          res.end(body);
        });
      });
      if (conf.timeoutSeconds) up.setTimeout(conf.timeoutSeconds * 1000, () => up.destroy(new Error('timeout')));
      up.on('error', () => {
        counts.errors += 1;
        if (!res.headersSent) page(res, 502, 'Application unavailable', 'The gateway could not reach the application.');
        else res.destroy();
      });
      if (conf.maxBodyMb) {
        let seen = 0;
        req.on('data', (chunk) => {
          seen += chunk.length;
          if (seen > conf.maxBodyMb * 1048576) {
            req.unpipe(up);
            up.destroy();
          }
        });
      }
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

const modes = { tunnel, connect, gateway, status };
if (!modes[mode]) {
  console.log(`VaultHost connector ${VERSION}
  tunnel   --token <token> [--tunnel <id>] [--config vh-connect.json]
  status   --token <token> [--tunnel <id>]
  connect  --tunnel <id> (--key <key> | --session <session> | --client-id <id> --client-secret <secret>) [--route <name> --port <port>]
  gateway  --token <token> [--port 8787] [--bind 127.0.0.1] [--trust-proxy] [--country-header cf-ipcountry]`);
  process.exit(mode ? 2 : 0);
}
modes[mode]().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
