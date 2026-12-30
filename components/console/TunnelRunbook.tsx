'use client';

import { ConnectorSetup } from '@/components/console/ConnectorSetup';
import { DeskCode, DeskNotice } from '@/components/console/DeskKit';

export function TunnelRunbook({
  tunnelId,
  name,
  token,
  publicUrl,
  online,
  paused,
  target,
}: {
  tunnelId: string;
  name: string;
  token?: string;
  publicUrl: string;
  online: boolean;
  paused: boolean;
  target: string;
}) {
  const unit = `vh-tunnel-${name}`.slice(0, 60);
  return (
    <div className="space-y-4">
      <ol className="space-y-3 text-xs text-text-secondary-v4">
        <li>
          <p className="font-semibold text-text-primary-v4">1. Create the named tunnel</p>
          <p className="mt-1">The tunnel is the durable object. Connectors, routes, and the public URL all belong to it.</p>
        </li>
        <li>
          <p className="font-semibold text-text-primary-v4">2. Install and run the connector on the origin machine</p>
          <p className="mt-1">
            Run the command on the machine that can reach {target || 'the local service'}. The connector makes outbound HTTPS only. No inbound port is opened.
          </p>
        </li>
        <li>
          <p className="font-semibold text-text-primary-v4">3. Wait until the tunnel is Healthy</p>
          <p className="mt-1">
            {paused
              ? 'This tunnel is paused. Resume it before the connector can carry traffic.'
              : online
                ? 'The connector is registered. The public URL can carry HTTP traffic to the local service.'
                : 'Status stays Inactive until that process checks in. After a replica has been seen and then drops, status is Down.'}
          </p>
        </li>
        <li>
          <p className="font-semibold text-text-primary-v4">4. Publish the application</p>
          <p className="mt-1">Open the public URL, or add a path route for another local service on the same connector.</p>
        </li>
        <li>
          <p className="font-semibold text-text-primary-v4">5. Add a replica if you need a second origin process</p>
          <p className="mt-1">Run the same connector command on another host. Replicas share this tunnel token and the same routes.</p>
        </li>
      </ol>

      {!token ? (
        <DeskNotice tone="warn">The connector token is shown only once. Rotate the token if you no longer have it, then copy the new install command.</DeskNotice>
      ) : null}

      <ConnectorSetup mode="tunnel" unit={unit} env={{ VH_TUNNEL: tunnelId, VH_TOKEN: token || '<connector token>' }} />

      {publicUrl ? <DeskCode label="Public URL" value={publicUrl} /> : null}
    </div>
  );
}
