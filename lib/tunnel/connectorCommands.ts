/** Install commands for the VaultHost connector. Client-safe. */

export const CONNECTOR_PATH = '/connectors/vh-connect.mjs';

export type ConnectorOs = 'linux' | 'macos' | 'windows' | 'docker';

export function connectorCommands(origin: string, mode: 'tunnel' | 'connect' | 'gateway', env: Record<string, string>, os: ConnectorOs, unit = 'vh-connect'): string {
  const base = origin.replace(/\/+$/, '');
  const vars: Record<string, string> = { VH_API: base, ...env };
  const file = `${base}${CONNECTOR_PATH}`;
  if (os === 'windows') {
    const sets = Object.entries(vars).map(([k, v]) => `$env:${k}="${v}"`).join('; ');
    return `Invoke-WebRequest ${file} -OutFile vh-connect.mjs; ${sets}; node vh-connect.mjs ${mode}`;
  }
  if (os === 'docker') {
    const flags = Object.entries(vars).map(([k, v]) => `-e ${k}=${v}`).join(' ');
    return `docker run -d --name ${unit} --restart unless-stopped --network host ${flags} node:22-alpine sh -c "wget -qO /vh.mjs ${file} && node /vh.mjs ${mode}"`;
  }
  const prefix = Object.entries(vars).map(([k, v]) => `${k}=${v}`).join(' ');
  return `curl -fsSLo vh-connect.mjs ${file} && ${prefix} node vh-connect.mjs ${mode}`;
}

export function systemdCommands(origin: string, mode: 'tunnel' | 'gateway', env: Record<string, string>, unit: string): string {
  const base = origin.replace(/\/+$/, '');
  const vars = Object.entries({ VH_API: base, ...env }).map(([k, v]) => `${k}=${v}`).join('\\n');
  return [
    'sudo mkdir -p /opt/vh-connect /etc/vh-connect',
    `sudo curl -fsSLo /opt/vh-connect/vh-connect.mjs ${base}${CONNECTOR_PATH}`,
    `printf '${vars}\\n' | sudo tee /etc/vh-connect/${unit}.env >/dev/null && sudo chmod 600 /etc/vh-connect/${unit}.env`,
    `printf '[Unit]\\nDescription=VaultHost connector\\nAfter=network-online.target\\n[Service]\\nEnvironmentFile=/etc/vh-connect/${unit}.env\\nExecStart=/usr/bin/env node /opt/vh-connect/vh-connect.mjs ${mode}\\nRestart=always\\nRestartSec=5\\n[Install]\\nWantedBy=multi-user.target\\n' | sudo tee /etc/systemd/system/${unit}.service >/dev/null`,
    `sudo systemctl daemon-reload && sudo systemctl enable --now ${unit}`,
  ].join('\n');
}
