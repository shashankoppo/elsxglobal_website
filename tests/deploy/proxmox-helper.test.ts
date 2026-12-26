import { describe, expect, it } from 'vitest';
import { buildHelperInstallCommand, helperApp, isHelperApp, listHelperApps } from '@/lib/deploy/proxmox-helper';

describe('proxmox helper catalog', () => {
  it('lists the community CT scripts and builds an allowlisted command', () => {
    expect(listHelperApps().length).toBeGreaterThan(700);
    expect(helperApp('debian')?.id).toBe('debian');
    expect(isHelperApp('helper:debian')).toBe(true);
    expect(isHelperApp('../etc/passwd')).toBe(false);
    const command = buildHelperInstallCommand({
      slug: 'debian',
      hostname: 'Node 01.example',
      cpu: 2,
      ramMb: 2048,
      diskGb: 20,
    });
    expect(command).toMatch(/raw.githubusercontent.com\/community-scripts\/ProxmoxVE\/main\/ct\/debian\.sh/);
    expect(command).toMatch(/var_hostname=node01example/);
    expect(command).toMatch(/mode=generated/);
  });
});
