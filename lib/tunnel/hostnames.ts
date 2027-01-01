/**
 * Public hostname lookup for named-tunnel ingress.
 * Hostnames live on tunnel route JSON. This is not a global anycast fleet.
 */

import { type PublicTunnelRow } from '@/lib/tunnel/publicHttp';
import { parsePublicHostname } from '@/lib/tunnel/routes';
import { sql } from '@/lib/zerotrust/db';

export { ingressConfig, publicHostnameUrl, tunnelCnameTarget } from '@/lib/tunnel/ingressCopy';

const SELECT = `id, name, subdomain, protocol, target, local_port, paused, access_app_id, routes`;

export async function findTunnelByPublicHostname(rawHost: string): Promise<PublicTunnelRow | null> {
  const host = parsePublicHostname(rawHost);
  if (!host) return null;
  const rows = await sql<PublicTunnelRow>(
    `SELECT ${SELECT}
       FROM public.cloud_tunnels
      WHERE EXISTS (
        SELECT 1
          FROM jsonb_array_elements(COALESCE(routes, '[]'::jsonb)) AS route
         WHERE lower(coalesce(route->>'hostname', '')) = $1
      )
      LIMIT 2`,
    [host],
  );
  return rows.length === 1 ? rows[0] : null;
}

export async function hostnameClaimedByOtherTunnel(tunnelId: string, hostnames: string[]): Promise<string | null> {
  const hosts = [...new Set(hostnames.map((value) => parsePublicHostname(value)).filter((value): value is string => Boolean(value)))];
  if (!hosts.length) return null;
  const rows = await sql<{ hostname: string }>(
    `SELECT DISTINCT lower(route->>'hostname') AS hostname
       FROM public.cloud_tunnels t
       CROSS JOIN LATERAL jsonb_array_elements(COALESCE(t.routes, '[]'::jsonb)) AS route
      WHERE t.id <> $1
        AND lower(coalesce(route->>'hostname', '')) = ANY($2::text[])
      LIMIT 1`,
    [tunnelId, hosts],
  );
  return rows[0]?.hostname || null;
}
