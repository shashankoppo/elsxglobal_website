'use client';

import { useEffect, useState } from 'react';
import { ConsoleTabs } from '@/components/console/ConsoleKit';
import { DeskCode } from '@/components/console/DeskKit';
import {
  cleanupCommands,
  connectorCommands,
  connectorConfigFile,
  connectorStatusCommand,
  serviceInstallCommands,
  type ConnectorOs,
} from '@/lib/tunnel/connectorCommands';

const LABELS: Record<ConnectorOs, string> = {
  linux: 'Linux',
  macos: 'macOS',
  windows: 'Windows',
  docker: 'Docker',
  kubernetes: 'Kubernetes',
};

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
  useEffect(() => setOrigin(window.location.origin), []);
  if (!origin) return null;
  const canService = mode !== 'connect';
  return (
    <div className="space-y-3">
      <ConsoleTabs items={(Object.keys(LABELS) as ConnectorOs[]).map((key) => ({ label: LABELS[key], active: os === key, onClick: () => setOs(key) }))} />
      <DeskCode label="Run in the foreground" value={connectorCommands(origin, mode, env, os, unit)} />
      {canService ? <DeskCode label="Install as a service" value={serviceInstallCommands(origin, mode === 'gateway' ? 'gateway' : 'tunnel', env, os, unit)} /> : null}
      {mode === 'tunnel' ? <DeskCode label="Check status" value={connectorStatusCommand(origin, env, os)} /> : null}
      {mode === 'tunnel' ? <DeskCode label="Connector config" value={connectorConfigFile(origin, mode, env)} /> : null}
      {canService ? <DeskCode label="Remove the service" value={cleanupCommands(os, unit)} /> : null}
      <p className="text-[11px] text-text-muted-v4">
        {os === 'docker' || os === 'kubernetes' ? 'Uses host networking so the connector can reach the local service.' : 'Needs Node.js 18 or newer on that machine.'} The connector only makes outbound HTTPS connections.
      </p>
    </div>
  );
}
