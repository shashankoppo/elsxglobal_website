import { execOverSsh } from '@/lib/deploy/remote-exec';
import {
  buildHelperInstallCommand,
  helperApp,
  helperSshTarget,
} from '@/lib/deploy/proxmox-helper';

export async function runHelperContainer(input: {
  slug: string;
  hostname: string;
  cpu: number;
  ramMb: number;
  diskGb: number;
  config?: Record<string, unknown>;
}): Promise<{ ok: boolean; output: string; command: string; ctid: string | null }> {
  const app = helperApp(input.slug);
  if (!app) {
    return { ok: false, output: 'Unknown helper app', command: '', ctid: null };
  }
  const command = buildHelperInstallCommand(input);
  const target = helperSshTarget(input.config || {});
  if (!target) {
    return {
      ok: false,
      output: 'Proxmox host SSH is not configured.',
      command,
      ctid: null,
    };
  }
  const result = await execOverSsh({
    host: target.host,
    port: target.port,
    username: target.username,
    password: target.password,
    command,
  });
  const output = [result.stdout, result.stderr].filter(Boolean).join('\n').slice(0, 8000);
  const ctidMatch = output.match(/\b(?:CT|ctid|Container)\D{0,12}(\d{3,5})\b/i);
  return {
    ok: result.code === 0,
    output: output.split(target.password).join('[redacted]'),
    command,
    ctid: ctidMatch?.[1] || null,
  };
}
