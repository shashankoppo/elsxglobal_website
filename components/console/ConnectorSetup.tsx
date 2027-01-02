'use client';

import { useEffect, useState } from 'react';
import { ConsoleTabs } from '@/components/console/ConsoleKit';
import { DeskCode } from '@/components/console/DeskKit';
import {
  CONNECTOR_OS_LABELS,
  cleanupCommands,
  connectorCommands,
  connectorConfigFile,
  connectorOsNote,
  connectorStatusCommand,
  detectConnectorOs,
  serviceInstallCommands,
  type ConnectorOs,
} from '@/lib/tunnel/connectorCommands';

export function ConnectorSetup({
  mode,
  env,
  unit,
}: {
  mode: 'tunnel' | 'connect' | 'gateway';
  env: Record<string, string>;
  unit: string;
}) {
  const [os, setOs] = useState<ConnectorOs>('linux');
  const [origin, setOrigin] = useState('');
  useEffect(() => {
    setOrigin(window.location.origin);
    setOs(detectConnectorOs(navigator.userAgent, navigator.platform));
  }, []);
  if (!origin) return null;
  const canService = mode !== 'connect';
  return (
    <div className="min-w-0 space-y-3">
      <ConsoleTabs items={(Object.keys(CONNECTOR_OS_LABELS) as ConnectorOs[]).map((key) => ({ label: CONNECTOR_OS_LABELS[key], active: os === key, onClick: () => setOs(key) }))} />
      {/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(origin) ? (
        <p className="text-[11px] text-text-secondary-v4 break-words">
          These install commands talk to this local desk so the connector can check in. Visitors open the public URL on this page, not this machine address.
        </p>
      ) : null}
      <DeskCode label="Run in the foreground" value={connectorCommands(origin, mode, env, os, unit)} />
      {canService ? <DeskCode label="Install as a service" value={serviceInstallCommands(origin, mode === 'gateway' ? 'gateway' : 'tunnel', env, os, unit)} /> : null}
      {mode === 'tunnel' ? <DeskCode label="Check status" value={connectorStatusCommand(origin, env, os, unit)} /> : null}
      {mode === 'tunnel' ? <DeskCode label="Connector config" value={connectorConfigFile(origin, mode, env)} /> : null}
      {canService ? <DeskCode label="Remove the service" value={cleanupCommands(os, unit)} /> : null}
      <p className="text-[11px] text-text-muted-v4">
        {connectorOsNote(os)} The connector only makes outbound HTTPS connections. Linux, Linux user, macOS, Windows, FreeBSD, Docker, and Kubernetes all use this same connector.
      </p>
    </div>
  );
}
