/** Client for the local Docker compute agent. Not a hypervisor fleet. */

export type ComputeHealth = {
  ok: boolean;
  docker: boolean;
  detail: string;
};

export type ComputeVps = {
  id: string;
  name: string;
  status: string;
  host: string;
  sshPort: number;
  username: string;
  password: string;
};

function agentUrl(): string {
  return String(process.env.COMPUTE_AGENT_URL || '').trim().replace(/\/+$/, '');
}

function agentToken(): string {
  return String(process.env.COMPUTE_AGENT_TOKEN || process.env.ADMIN_SECRET || '').trim();
}

export function computeAgentConfigured(): boolean {
  return Boolean(agentUrl() && agentToken());
}

async function agentFetch(path: string, init?: RequestInit): Promise<Response> {
  const base = agentUrl();
  const token = agentToken();
  if (!base || !token) throw new Error('Compute agent is not configured.');
  return fetch(`${base}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      'x-compute-token': token,
      ...(init?.headers || {}),
    },
  });
}

export async function probeComputeAgent(): Promise<ComputeHealth> {
  if (!computeAgentConfigured()) {
    return { ok: false, docker: false, detail: 'Compute agent URL or token is not set.' };
  }
  try {
    const res = await agentFetch('/health');
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; docker?: boolean; detail?: string };
    return {
      ok: Boolean(res.ok && json.ok),
      docker: Boolean(json.docker),
      detail: String(json.detail || (res.ok ? 'Compute agent answered.' : 'Compute agent did not answer.')),
    };
  } catch (error) {
    return {
      ok: false,
      docker: false,
      detail: error instanceof Error ? error.message : 'Compute agent unreachable.',
    };
  }
}

export async function createComputeVps(input: {
  serviceId: string;
  hostname: string;
  vcpu: number;
  ramMb: number;
  diskGb: number;
  sshKey?: string;
}): Promise<ComputeVps> {
  const res = await agentFetch('/vps', { method: 'POST', body: JSON.stringify(input) });
  const json = (await res.json().catch(() => ({}))) as ComputeVps & { error?: string };
  if (!res.ok) throw new Error(json.error || 'The compute agent did not create the server.');
  return json;
}

export async function mutateComputeVps(id: string, action: 'start' | 'stop' | 'restart' | 'delete'): Promise<void> {
  const res = await agentFetch(`/vps/${encodeURIComponent(id)}/${action}`, { method: 'POST', body: '{}' });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(json.error || `The compute agent did not ${action} the server.`);
  }
}

export async function createComputeWorkload(input: {
  namespace: string;
  name: string;
  image: string;
  port?: number | null;
}): Promise<{ id: string; hostPort: number | null; status: string }> {
  const res = await agentFetch('/workloads', { method: 'POST', body: JSON.stringify(input) });
  const json = (await res.json().catch(() => ({}))) as { id?: string; hostPort?: number | null; status?: string; error?: string };
  if (!res.ok || !json.id) throw new Error(json.error || 'The compute agent did not start the workload.');
  return { id: json.id, hostPort: json.hostPort ?? null, status: json.status || 'running' };
}

export async function deleteComputeWorkload(id: string): Promise<void> {
  const res = await agentFetch(`/workloads/${encodeURIComponent(id)}/delete`, { method: 'POST', body: '{}' });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(json.error || 'The compute agent did not delete the workload.');
  }
}
