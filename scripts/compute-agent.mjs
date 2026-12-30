#!/usr/bin/env node
/**
 * Local Docker compute agent. Creates SSH VPS containers and user workloads
 * on this host. Not a multi-node hypervisor fleet.
 */
import crypto from 'crypto';
import http from 'http';

const PORT = Number(process.env.COMPUTE_AGENT_PORT || 9477);
const TOKEN = String(process.env.COMPUTE_AGENT_TOKEN || process.env.ADMIN_SECRET || '').trim();
const SOCKET = process.env.DOCKER_SOCKET || '/var/run/docker.sock';
const PUBLIC_HOST = String(process.env.COMPUTE_PUBLIC_HOST || '').trim();
const VPS_IMAGE = process.env.COMPUTE_VPS_IMAGE || 'lscr.io/linuxserver/openssh-server:latest';

function timingSafeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function docker(method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = http.request(
      {
        socketPath: SOCKET,
        path,
        method,
        headers: payload
          ? { 'Content-Type': 'application/json', 'Content-Length': payload.length }
          : {},
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = raw ? JSON.parse(raw) : null;
          } catch {
            json = raw;
          }
          resolve({ status: res.statusCode || 0, json, raw });
        });
      },
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function dockerOk() {
  try {
    const res = await docker('GET', '/_ping');
    return res.status === 200;
  } catch {
    return false;
  }
}

async function pull(image) {
  const [name, tag = 'latest'] = image.split(':');
  await new Promise((resolve, reject) => {
    const req = http.request(
      {
        socketPath: SOCKET,
        path: `/images/create?fromImage=${encodeURIComponent(name)}&tag=${encodeURIComponent(tag)}`,
        method: 'POST',
      },
      (res) => {
        res.on('data', () => undefined);
        res.on('end', resolve);
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function hostPortFor(id, base) {
  const n = parseInt(crypto.createHash('sha256').update(id).digest('hex').slice(0, 4), 16);
  return base + (n % 800);
}

function containerName(prefix, id) {
  return `${prefix}-${String(id).replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 40)}`;
}

async function inspect(name) {
  return docker('GET', `/containers/${encodeURIComponent(name)}/json`);
}

async function createVps(body) {
  const serviceId = String(body.serviceId || '');
  if (!serviceId) throw new Error('serviceId is required');
  const name = containerName('vh-vps', serviceId);
  const existing = await inspect(name);
  if (existing.status === 200) {
    const ports = existing.json?.NetworkSettings?.Ports?.['2222/tcp'] || [];
    return {
      id: serviceId,
      name,
      status: existing.json?.State?.Running ? 'running' : 'stopped',
      host: PUBLIC_HOST || '127.0.0.1',
      sshPort: Number(ports[0]?.HostPort || 22),
      username: 'vault',
      password: '',
    };
  }
  await pull(VPS_IMAGE);
  const password = crypto.randomBytes(12).toString('base64url');
  const sshPort = hostPortFor(serviceId, 22000);
  const memory = Math.max(256, Number(body.ramMb) || 1024) * 1024 * 1024;
  const nanoCpus = Math.max(1, Number(body.vcpu) || 1) * 1e9;
  const env = [
    'PUID=1000',
    'PGID=1000',
    'TZ=Asia/Kolkata',
    'USER_NAME=vault',
    `USER_PASSWORD=${password}`,
    'PASSWORD_ACCESS=true',
    'SUDO_ACCESS=true',
  ];
  if (body.sshKey) env.push(`PUBLIC_KEY=${body.sshKey}`);
  const created = await docker('POST', `/containers/create?name=${encodeURIComponent(name)}`, {
    Image: VPS_IMAGE,
    Env: env,
    ExposedPorts: { '2222/tcp': {} },
    HostConfig: {
      Memory: memory,
      NanoCpus: nanoCpus,
      PortBindings: { '2222/tcp': [{ HostPort: String(sshPort) }] },
      RestartPolicy: { Name: 'unless-stopped' },
    },
    Labels: { 'vaulthost.service': serviceId, 'vaulthost.kind': 'vps' },
  });
  if (created.status >= 300) throw new Error('Docker did not create the VPS container.');
  const started = await docker('POST', `/containers/${encodeURIComponent(name)}/start`);
  if (started.status >= 300 && started.status !== 304) throw new Error('Docker did not start the VPS container.');
  return {
    id: serviceId,
    name,
    status: 'running',
    host: PUBLIC_HOST || '127.0.0.1',
    sshPort,
    username: 'vault',
    password,
  };
}

async function mutateVps(id, action) {
  const name = containerName('vh-vps', id);
  if (action === 'delete') {
    await docker('POST', `/containers/${encodeURIComponent(name)}/stop`);
    const removed = await docker('DELETE', `/containers/${encodeURIComponent(name)}?force=true`);
    if (removed.status >= 300 && removed.status !== 404) throw new Error('Docker did not delete the VPS container.');
    return;
  }
  const path =
    action === 'start'
      ? `/containers/${encodeURIComponent(name)}/start`
      : action === 'stop'
        ? `/containers/${encodeURIComponent(name)}/stop`
        : `/containers/${encodeURIComponent(name)}/restart`;
  const res = await docker('POST', path);
  if (res.status >= 300 && res.status !== 304) throw new Error(`Docker did not ${action} the VPS container.`);
}

async function createWorkload(body) {
  const namespace = String(body.namespace || 'default');
  const name = String(body.name || '');
  const image = String(body.image || '');
  if (!name || !image) throw new Error('Workload name and image are required.');
  const cname = containerName('vh-wl', `${namespace}-${name}`);
  await pull(image);
  const port = Number(body.port) || 0;
  const hostPort = port ? hostPortFor(`${namespace}-${name}`, 18000) : 0;
  const created = await docker('POST', `/containers/create?name=${encodeURIComponent(cname)}`, {
    Image: image,
    ExposedPorts: port ? { [`${port}/tcp`]: {} } : {},
    HostConfig: {
      PortBindings: port ? { [`${port}/tcp`]: [{ HostPort: String(hostPort) }] } : {},
      RestartPolicy: { Name: 'unless-stopped' },
    },
    Labels: { 'vaulthost.kind': 'workload', 'vaulthost.namespace': namespace },
  });
  if (created.status >= 300) throw new Error('Docker did not create the workload.');
  const started = await docker('POST', `/containers/${encodeURIComponent(cname)}/start`);
  if (started.status >= 300 && started.status !== 304) throw new Error('Docker did not start the workload.');
  return { id: cname, hostPort: hostPort || null, status: 'running' };
}

async function deleteWorkload(id) {
  await docker('POST', `/containers/${encodeURIComponent(id)}/stop`);
  const removed = await docker('DELETE', `/containers/${encodeURIComponent(id)}?force=true`);
  if (removed.status >= 300 && removed.status !== 404) throw new Error('Docker did not delete the workload.');
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

if (!TOKEN) {
  console.error('COMPUTE_AGENT_TOKEN or ADMIN_SECRET is required.');
  process.exit(1);
}

const server = http.createServer(async (req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  try {
    if (req.url === '/health') {
      const docker = await dockerOk();
      return send(docker ? 200 : 503, {
        ok: docker,
        docker,
        detail: docker ? 'Docker engine answered.' : 'Docker engine is not reachable.',
      });
    }
    if (!timingSafeEqual(req.headers['x-compute-token'], TOKEN)) {
      return send(401, { error: 'Unauthorized' });
    }
    const url = new URL(req.url || '/', 'http://compute.local');
    if (req.method === 'POST' && url.pathname === '/vps') {
      return send(200, await createVps(await readBody(req)));
    }
    const vps = url.pathname.match(/^\/vps\/([^/]+)\/(start|stop|restart|delete)$/);
    if (req.method === 'POST' && vps) {
      await mutateVps(decodeURIComponent(vps[1]), vps[2]);
      return send(200, { ok: true });
    }
    if (req.method === 'POST' && url.pathname === '/workloads') {
      return send(200, await createWorkload(await readBody(req)));
    }
    const workload = url.pathname.match(/^\/workloads\/([^/]+)\/delete$/);
    if (req.method === 'POST' && workload) {
      await deleteWorkload(decodeURIComponent(workload[1]));
      return send(200, { ok: true });
    }
    return send(404, { error: 'Not found' });
  } catch (error) {
    return send(503, { error: error instanceof Error ? error.message : 'Compute agent failed.' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`compute-agent listening on ${PORT}`);
});
