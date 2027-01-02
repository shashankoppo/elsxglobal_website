/** Install commands for the VaultHost connector. Client-safe. */

export const CONNECTOR_PATH = '/connectors/vh-connect.mjs';

export type ConnectorOs = 'linux' | 'linuxuser' | 'macos' | 'windows' | 'freebsd' | 'docker' | 'kubernetes';

export function detectConnectorOs(userAgent = '', platform = ''): ConnectorOs {
  const haystack = `${userAgent} ${platform}`.toLowerCase();
  if (haystack.includes('win')) return 'windows';
  if (haystack.includes('mac')) return 'macos';
  if (haystack.includes('freebsd')) return 'freebsd';
  return 'linux';
}

export const CONNECTOR_OS_LABELS: Record<ConnectorOs, string> = {
  linux: 'Linux',
  linuxuser: 'Linux user',
  macos: 'macOS',
  windows: 'Windows',
  freebsd: 'FreeBSD',
  docker: 'Docker',
  kubernetes: 'Kubernetes',
};

function isLoopbackHost(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
}

function dockerReachableOrigin(origin: string): string {
  try {
    const url = new URL(origin);
    if (isLoopbackHost(url.hostname)) {
      url.hostname = 'host.docker.internal';
      return url.toString().replace(/\/+$/, '');
    }
  } catch {
    /* keep the provided origin */
  }
  return origin.replace(/\/+$/, '');
}

function resolvedOrigin(origin: string, os: ConnectorOs): string {
  return (os === 'docker' ? dockerReachableOrigin(origin) : origin).replace(/\/+$/, '');
}

function envFlags(vars: Record<string, string>): string {
  return Object.entries(vars)
    .map(([k, v]) => `-e ${k}=${v}`)
    .join(' ');
}

function posixDownload(origin: string, dest: string, freebsd = false): string {
  const file = `${origin}${CONNECTOR_PATH}`;
  if (freebsd) return `fetch -o ${dest} ${file}`;
  return `curl -fsSLo ${dest} ${file}`;
}

export function connectorCommands(origin: string, mode: 'tunnel' | 'connect' | 'gateway', env: Record<string, string>, os: ConnectorOs, unit = 'vh-connect'): string {
  const base = resolvedOrigin(origin, os);
  const vars: Record<string, string> = { VH_API: base, ...env };
  const file = `${base}${CONNECTOR_PATH}`;
  if (os === 'windows') {
    const sets = Object.entries(vars).map(([k, v]) => `$env:${k}="${v}"`).join('; ');
    return `Invoke-WebRequest ${file} -OutFile vh-connect.mjs; ${sets}; node vh-connect.mjs ${mode}`;
  }
  if (os === 'docker') {
    const flags = envFlags({ ...vars, VH_ORIGIN_HOST: 'host.docker.internal' });
    return `docker run -d --name ${unit} --restart unless-stopped --add-host=host.docker.internal:host-gateway ${flags} node:22-alpine sh -c "wget -qO /vh.mjs ${file} && node /vh.mjs ${mode}"`;
  }
  if (os === 'kubernetes') {
    const downloadOrigin = dockerReachableOrigin(origin);
    const k8sVars: Record<string, string> = { VH_API: downloadOrigin, ...env };
    const secretKey = k8sVars.VH_TOKEN ? 'VH_TOKEN' : k8sVars.VH_KEY ? 'VH_KEY' : '';
    const k8sFile = `${downloadOrigin}${CONNECTOR_PATH}`;
    const envYaml = Object.entries(k8sVars)
      .filter(([k]) => k !== secretKey)
      .map(([k, v]) => `        - name: ${k}\n          value: "${v}"`)
      .concat(
        secretKey
          ? [`        - name: ${secretKey}\n          valueFrom:\n            secretKeyRef:\n              name: ${unit}\n              key: token`]
          : [],
      )
      .join('\n');
    const secretDoc = secretKey
      ? `apiVersion: v1
kind: Secret
metadata:
  name: ${unit}
type: Opaque
stringData:
  token: "${k8sVars[secretKey]}"
---
`
      : '';
    return `${secretDoc}apiVersion: apps/v1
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
        command: ["sh", "-c", "wget -qO /vh.mjs ${k8sFile} && node /vh.mjs ${mode}"]
        env:
${envYaml}`;
  }
  const prefix = Object.entries(vars).map(([k, v]) => `${k}=${v}`).join(' ');
  if (os === 'freebsd') return `${posixDownload(base, 'vh-connect.mjs', true)} && ${prefix} node vh-connect.mjs ${mode}`;
  return `${posixDownload(base, 'vh-connect.mjs')} && ${prefix} node vh-connect.mjs ${mode}`;
}

export function connectorStatusCommand(origin: string, env: Record<string, string>, os: ConnectorOs, unit = 'vh-connect'): string {
  const base = os === 'kubernetes' ? dockerReachableOrigin(origin) : resolvedOrigin(origin, os);
  const vars: Record<string, string> = { VH_API: base, ...env };
  if (os === 'windows') {
    const sets = Object.entries(vars).map(([k, v]) => `$env:${k}="${v}"`).join('; ');
    return `${sets}; node vh-connect.mjs status`;
  }
  if (os === 'docker') return `docker logs --tail 80 ${unit}; docker exec ${unit} node /vh.mjs status`;
  if (os === 'kubernetes') return `kubectl logs deploy/${unit} --tail=80; kubectl exec deploy/${unit} -- node /vh.mjs status`;
  const prefix = Object.entries(vars).map(([k, v]) => `${k}=${v}`).join(' ');
  return `${prefix} node vh-connect.mjs status`;
}

export function connectorConfigFile(origin: string, mode: 'tunnel' | 'connect' | 'gateway', env: Record<string, string>): string {
  const body = { api: origin.replace(/\/+$/, ''), mode, ...Object.fromEntries(Object.entries(env).map(([k, v]) => [k.replace(/^VH_/, '').toLowerCase(), v])) };
  return `${JSON.stringify(body, null, 2)}\n`;
}

function systemdUserCommands(origin: string, mode: 'tunnel' | 'gateway', env: Record<string, string>, unit: string): string {
  const base = origin.replace(/\/+$/, '');
  const vars = Object.entries({ VH_API: base, ...env }).map(([k, v]) => `${k}=${v}`).join('\\n');
  return [
    'mkdir -p "$HOME/.config/systemd/user" "$HOME/.vh-connect"',
    `curl -fsSLo "$HOME/.vh-connect/vh-connect.mjs" ${base}${CONNECTOR_PATH}`,
    `printf '${vars}\\n' > "$HOME/.vh-connect/${unit}.env" && chmod 600 "$HOME/.vh-connect/${unit}.env"`,
    `printf '[Unit]\\nDescription=VaultHost connector\\nAfter=network-online.target\\n[Service]\\nEnvironmentFile=%h/.vh-connect/${unit}.env\\nExecStart=/usr/bin/env node %h/.vh-connect/vh-connect.mjs ${mode}\\nRestart=always\\nRestartSec=5\\n[Install]\\nWantedBy=default.target\\n' > "$HOME/.config/systemd/user/${unit}.service"`,
    `systemctl --user daemon-reload && systemctl --user enable --now ${unit}`,
    'loginctl enable-linger "$USER"',
  ].join('\n');
}

function freebsdServiceCommands(origin: string, mode: 'tunnel' | 'gateway', env: Record<string, string>, unit: string): string {
  const base = origin.replace(/\/+$/, '');
  const vars = Object.entries({ VH_API: base, ...env }).map(([k, v]) => `${k}=${v}`).join(' ');
  return [
    'mkdir -p "$HOME/.vh-connect"',
    `fetch -o "$HOME/.vh-connect/vh-connect.mjs" ${base}${CONNECTOR_PATH}`,
    `printf '#!/bin/sh\\n${vars} exec node "$HOME/.vh-connect/vh-connect.mjs" ${mode}\\n' > "$HOME/.vh-connect/${unit}.sh"`,
    `chmod 700 "$HOME/.vh-connect/${unit}.sh"`,
    `daemon -r -f -p "$HOME/.vh-connect/${unit}.pid" "$HOME/.vh-connect/${unit}.sh"`,
  ].join('\n');
}

function dockerComposeCommands(origin: string, mode: 'tunnel' | 'connect' | 'gateway', env: Record<string, string>, unit: string): string {
  const run = connectorCommands(origin, mode, env, 'docker', unit);
  const base = dockerReachableOrigin(origin);
  const vars = { VH_API: base, ...env, VH_ORIGIN_HOST: 'host.docker.internal' };
  const envYaml = Object.entries(vars)
    .map(([k, v]) => `      ${k}: "${v}"`)
    .join('\n');
  return [
    run,
    '',
    `# Or save this as ${unit}.compose.yml and run: docker compose -f ${unit}.compose.yml up -d`,
    'services:',
    `  ${unit}:`,
    '    image: node:22-alpine',
    `    container_name: ${unit}`,
    '    restart: unless-stopped',
    '    extra_hosts:',
    '      - "host.docker.internal:host-gateway"',
    '    environment:',
    envYaml,
    `    command: ["sh", "-c", "wget -qO /vh.mjs ${base}${CONNECTOR_PATH} && node /vh.mjs ${mode}"]`,
  ].join('\n');
}

export function serviceInstallCommands(origin: string, mode: 'tunnel' | 'gateway', env: Record<string, string>, os: ConnectorOs, unit: string): string {
  if (os === 'linux') return systemdCommands(origin, mode, env, unit);
  if (os === 'linuxuser') return systemdUserCommands(origin, mode, env, unit);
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
    const envLines = Object.entries(vars)
      .map(([k, v]) => `$env:${k} = "${v}"`)
      .join('\n');
    return [
      `$root = Join-Path $env:LOCALAPPDATA "VaultHost\\vh-connect"`,
      `New-Item -ItemType Directory -Force -Path $root | Out-Null`,
      `Invoke-WebRequest ${base}${CONNECTOR_PATH} -OutFile (Join-Path $root "vh-connect.mjs")`,
      `$node = (Get-Command node -ErrorAction Stop).Source`,
      `$launcher = Join-Path $root "${unit}.ps1"`,
      '$launcherBody = @"',
      envLines,
      `& "$node" (Join-Path $root "vh-connect.mjs") ${mode}`,
      '"@',
      `Set-Content -Path $launcher -Value $launcherBody -Encoding UTF8`,
      `$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument ('-NoProfile -ExecutionPolicy Bypass -File "' + $launcher + '"') -WorkingDirectory $root`,
      `$trigger = New-ScheduledTaskTrigger -AtLogOn`,
      `$settings = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries`,
      `Register-ScheduledTask -TaskName "${unit}" -Action $action -Trigger $trigger -Settings $settings -Force`,
      `Start-ScheduledTask -TaskName "${unit}"`,
    ].join('\n');
  }
  if (os === 'freebsd') return freebsdServiceCommands(origin, mode, env, unit);
  if (os === 'docker') return dockerComposeCommands(origin, mode, env, unit);
  if (os === 'kubernetes') {
    return `${connectorCommands(origin, mode, env, 'kubernetes', unit)}\n# Save the manifest above as ${unit}.yaml, then:\nkubectl apply -f ${unit}.yaml`;
  }
  return systemdCommands(origin, mode, env, unit);
}

export function cleanupCommands(os: ConnectorOs, unit: string): string {
  if (os === 'windows') return `Stop-ScheduledTask -TaskName "${unit}" -ErrorAction SilentlyContinue; Unregister-ScheduledTask -TaskName "${unit}" -Confirm:$false; Remove-Item -Recurse -Force (Join-Path $env:LOCALAPPDATA "VaultHost\\vh-connect") -ErrorAction SilentlyContinue`;
  if (os === 'macos') return `launchctl unload "$HOME/Library/LaunchAgents/${unit}.plist"; rm -f "$HOME/Library/LaunchAgents/${unit}.plist"`;
  if (os === 'linuxuser') return `systemctl --user disable --now ${unit}; rm -f "$HOME/.config/systemd/user/${unit}.service" "$HOME/.vh-connect/${unit}.env"`;
  if (os === 'freebsd') return `if [ -f "$HOME/.vh-connect/${unit}.pid" ]; then kill "$(cat "$HOME/.vh-connect/${unit}.pid")"; fi; rm -f "$HOME/.vh-connect/${unit}.pid" "$HOME/.vh-connect/${unit}.sh"`;
  if (os === 'docker') return `docker rm -f ${unit}; docker compose -f ${unit}.compose.yml down --remove-orphans`;
  if (os === 'kubernetes') return `kubectl delete deployment ${unit}; kubectl delete secret ${unit} --ignore-not-found`;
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

export function connectorOsNote(os: ConnectorOs): string {
  if (os === 'linux') return 'Needs Node.js 18 or newer and sudo for the systemd service.';
  if (os === 'linuxuser') return 'Needs Node.js 18 or newer. The user service does not need sudo. Enable linger so it stays up after logout.';
  if (os === 'macos') return 'Needs Node.js 18 or newer. The LaunchAgent starts when this user signs in.';
  if (os === 'windows') return 'Needs Node.js 18 or newer. The scheduled task starts at logon for this Windows user.';
  if (os === 'freebsd') return 'Needs Node.js 18 or newer and fetch. daemon(8) keeps the connector running.';
  if (os === 'docker') return 'The container reaches the host service through host.docker.internal, including Docker Desktop.';
  return 'The pod uses host networking so it can reach the local service on that node.';
}
