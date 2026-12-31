import net from 'node:net';

export type HyperdriveProbe = {
  poolConnected: boolean;
  poolLatency: number | null;
  reason: string;
};

export function sanitizeOriginHost(raw: unknown): string | null {
  const value = String(raw || '').trim().toLowerCase();
  if (!value || value.length > 200) return null;
  if (/[\s/\\]/.test(value)) return null;
  return value;
}

export function sanitizeOriginPort(raw: unknown): number | null {
  const port = Number(raw || 5432);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return port;
}

export async function probeHyperdriveOrigin(hostRaw: unknown, portRaw: unknown): Promise<HyperdriveProbe> {
  const host = sanitizeOriginHost(hostRaw);
  const port = sanitizeOriginPort(portRaw);
  if (!host || !port) {
    return { poolConnected: false, poolLatency: null, reason: 'Origin host and port are required before a probe can run.' };
  }

  const started = Date.now();
  return await new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const finish = (result: HyperdriveProbe) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };
    const timer = setTimeout(() => {
      finish({
        poolConnected: false,
        poolLatency: null,
        reason: `TCP probe to ${host}:${port} timed out. No connection pooler is attached; this is an origin reachability check.`,
      });
    }, 2500);
    socket.once('connect', () => {
      clearTimeout(timer);
      finish({
        poolConnected: true,
        poolLatency: Date.now() - started,
        reason: `TCP probe reached ${host}:${port}. This is origin latency, not a pooled Hyperdrive fleet.`,
      });
    });
    socket.once('error', (error) => {
      clearTimeout(timer);
      finish({
        poolConnected: false,
        poolLatency: null,
        reason: `TCP probe to ${host}:${port} failed: ${String(error.message || 'unreachable').slice(0, 120)}`,
      });
    });
  });
}
