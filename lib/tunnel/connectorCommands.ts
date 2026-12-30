/** Install commands for the VaultHost connector. Client-safe. */

export const CONNECTOR_PATH = '/connectors/vh-connect.mjs';

export type ConnectorOs = 'linux' | 'macos' | 'windows' | 'docker' | 'kubernetes';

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
  if (os === 'kubernetes') {
    const envYaml = Object.entries(vars).map(([k, v]) => `        - name: ${k}\n          value: "${v}"`).join('\n');
    return `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${unit}
spec:
  replicas: 1
  selector:
    matchLabels:
      app: ${unit}
  template:
    metadata:
      labels:
        app: ${unit}
    spec:
      hostNetwork: true
      containers:
      - name: connector
        image: node:22-alpine
        command: ["sh", "-c", "wget -qO /vh.mjs ${file} && node /vh.mjs ${mode}"]
        env:
${envYaml}`;
  }
  const prefix = Object.entries(vars).map(([k, v]) => `${k}=${v}`).join(' ');
  return `curl -fsSLo vh-connect.mjs ${file} && ${prefix} node vh-connect.mjs ${mode}`;
}

export function connectorStatusCommand(origin: string, env: Record<string, string>, os: ConnectorOs): string {
  const base = origin.replace(/\/+$/, '');
  const vars: Record<string, string> = { VH_API: base, ...env };
  if (os === 'windows') {
    const sets = Object.entries(vars).map(([k, v]) => `$env:${k}="${v}"`).join('; ');
    return `${sets}; node vh-connect.mjs status`;
  }
  const prefix = Object.entries(vars).map(([k, v]) => `${k}=${v}`).join(' ');
  return `${prefix} node vh-connect.mjs status`;
}

export function connectorConfigFile(origin: string, mode: 'tunnel' | 'connect' | 'gateway', env: Record<string, string>): string {
  const body = { api: origin.replace(/\/+$/, ''), mode, ...Object.fromEntries(Object.entries(env).map(([k, v]) => [k.replace(/^VH_/, '').toLowerCase(), v])) };
  return `${JSON.stringify(body, null, 2)}\n`;
}

export function serviceInstallCommands(origin: string, mode: 'tunnel' | 'gateway', env: Record<string, string>, os: ConnectorOs, unit: string): string {
  if (os === 'linux') return systemdCommands(origin, mode, env, unit);
  const base = origin.replace(/\/+$/, '');
  const vars = { VH_API: base, ...env };
  if (os === 'macos') {
    const envXml = Object.entries(vars).map(([k, v]) => `    <key>${k}</key><string>${v}</string>`).join('\n');
    return [
      `mkdir -p "$HOME/Library/LaunchAgents" "$HOME/.vh-connect"`,
      `curl -fsSLo "$HOME/.vh-connect/vh-connect.mjs" ${base}${CONNECTOR_PATH}`,
      `cat > "$HOME/Library/LaunchAgents/${unit}.plist" <<EOF`,
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<plist version="1.0"><dict>`,
      `  <key>Label</key><string>${unit}</string>`,
      `  <key>ProgramArguments</key><array><string>/usr/bin/env</string><string>node</string><string>$HOME/.vh-connect/vh-connect.mjs</string><string>${mode}</string></array>`,
      `  <key>EnvironmentVariables</key><dict>`,
      envXml,
      `  </dict>`,
      `  <key>RunAtLoad</key><true/>`,
      `  <key>KeepAlive</key><true/>`,
      `</dict></plist>`,
      `EOF`,
      `launchctl unload "$HOME/Library/LaunchAgents/${unit}.plist" >/dev/null 2>&1 || true`,
      `launchctl load "$HOME/Library/LaunchAgents/${unit}.plist"`,
    ].join('\n');
  }
  if (os === 'windows') {
    const flags = Object.entries(vars)
      .map(([k, v]) => `--${k.replace(/^VH_/, '').toLowerCase().replace(/_/g, '-')} "${v}"`)
      .join(' ');
    return [
      `Invoke-WebRequest ${base}${CONNECTOR_PATH} -OutFile vh-connect.mjs`,
      `$action = New-ScheduledTaskAction -Execute "node" -Argument "vh-connect.mjs ${mode} ${flags}" -WorkingDirectory (Get-Location)`,
      `$trigger = New-ScheduledTaskTrigger -AtStartup`,
      `Register-ScheduledTask -TaskName "${unit}" -Action $action -Trigger $trigger -Force`,
      `Start-ScheduledTask -TaskName "${unit}"`,
    ].join('\n');
  }
  if (os === 'docker') return connectorCommands(origin, mode, env, 'docker', unit);
  if (os === 'kubernetes') {
    return `${connectorCommands(origin, mode, env, 'kubernetes', unit)}\n# Save the manifest above as ${unit}.yaml, then:\nkubectl apply -f ${unit}.yaml`;
  }
  return systemdCommands(origin, mode, env, unit);
}

export function cleanupCommands(os: ConnectorOs, unit: string): string {
  if (os === 'windows') return `Stop-ScheduledTask -TaskName "${unit}" -ErrorAction SilentlyContinue; Unregister-ScheduledTask -TaskName "${unit}" -Confirm:$false`;
  if (os === 'macos') return `launchctl unload "$HOME/Library/LaunchAgents/${unit}.plist"; rm -f "$HOME/Library/LaunchAgents/${unit}.plist"`;
  if (os === 'docker') return `docker rm -f ${unit}`;
  if (os === 'kubernetes') return `kubectl delete deployment ${unit}`;
  return `sudo systemctl disable --now ${unit}; sudo rm -f /etc/systemd/system/${unit}.service /etc/vh-connect/${unit}.env`;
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
