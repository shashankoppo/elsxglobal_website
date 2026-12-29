'use client';

import { useEffect, useState } from 'react';
import { ConsoleTabs } from '@/components/console/ConsoleKit';
import { DeskCode } from '@/components/console/DeskKit';
import { connectorCommands, systemdCommands, type ConnectorOs } from '@/lib/tunnel/connectorCommands';

const LABELS: Record<ConnectorOs, string> = { linux: 'Linux', macos: 'macOS', windows: 'Windows', docker: 'Docker' };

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
  return (
    <div className="space-y-3">
      <ConsoleTabs items={(Object.keys(LABELS) as ConnectorOs[]).map((key) => ({ label: LABELS[key], active: os === key, onClick: () => setOs(key) }))} />
      <DeskCode label="Run in the foreground" value={connectorCommands(origin, mode, env, os, unit)} />
      {os === 'linux' && mode !== 'connect' ? <DeskCode label="Install as a service" value={systemdCommands(origin, mode, env, unit)} /> : null}
      <p className="text-[11px] text-text-muted-v4">
        {os === 'docker' ? 'Uses host networking on a Linux Docker host.' : 'Needs Node.js 18 or newer on that machine.'} The connector only makes outbound HTTPS connections.
      </p>
    </div>
  );
}
