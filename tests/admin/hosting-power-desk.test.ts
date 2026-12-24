import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  HOSTING_POWER_STAFF_SELECT,
  hostingPowerInventoryEmptyCopy,
  hostingServiceMatchesQuery,
  mapAdminHostingService,
  powerActionAllowed,
  staffHostingPowerHonestyCopy,
  staffPayloadLeaksSecret,
  stripHostingPowerSecrets,
  summarizeHostingServices,
} from '@/lib/admin/hostingPowerDesk';

const ROOT = process.cwd();
const FULL_PASSWORD = 'CustomerSecretPass-NEVER-LIST';

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

const staffManagedRow = {
  id: '11111111-1111-4111-8111-111111111111',
  user_id: '22222222-2222-4222-8222-222222222222',
  org_id: '33333333-3333-4333-8333-333333333333',
  plan_id: 'vps-standard',
  plan_name: 'VPS Standard',
  hostname: 'vps-staff.example',
  status: 'pending_provisioning',
  setup_status: 'awaiting_credentials',
  provisioning_mode: 'manual',
  adapter: '',
  location: 'pune',
  password: FULL_PASSWORD,
  username: 'root',
  manual_setup_notes: `password: ${FULL_PASSWORD}`,
  created_at: '2026-12-01T00:00:00.000Z',
};

describe('admin hosting-power desk', () => {
  it('maps stored inventory without passwords and keeps staff-managed power off', () => {
    const service = mapAdminHostingService(staffManagedRow, 'owner@example.com');
    expect(service.ownerEmail).toBe('owner@example.com');
    expect(service.hostname).toBe('vps-staff.example');
    expect(service.planName).toBe('VPS Standard');
    expect(service.location).toBe('pune');
    expect(service.fulfillmentLabel).toBe('Staff-managed');
    expect(service.staffManaged).toBe(true);
    expect(service.powerLive).toBe(false);
    expect(service.powerStatusLabel).toMatch(/power not live/);
    expect(service.credentialLabel).toMatch(/Waiting for staff to deliver credentials/);
    expect(service.firewallLive).toBe(false);
    expect(service.osReinstallLive).toBe(false);
    expect(service.metricsCollected).toBe(false);
    expect(service.consoleUrl).toBeNull();
    expect(JSON.stringify(service)).not.toMatch(/CustomerSecretPass-NEVER-LIST|"password"|manual_setup_notes/i);
    expect(service).not.toHaveProperty('password');
    expect(service).not.toHaveProperty('username');
    expect(service).not.toHaveProperty('manual_setup_notes');
    expect(powerActionAllowed(service)).toBe(false);
  });

  it('reports power live only when a stored hypervisor adapter is assigned', () => {
    const live = mapAdminHostingService(
      {
        ...staffManagedRow,
        status: 'active',
        setup_status: 'ready',
        provisioning_mode: 'auto',
        adapter: 'proxmox',
        ip_address: '203.0.113.10',
        password: FULL_PASSWORD,
      },
      'owner@example.com',
    );
    expect(live.staffManaged).toBe(false);
    expect(live.powerLive).toBe(true);
    expect(live.adapterLabel).toBe('proxmox');
    expect(powerActionAllowed(live)).toBe(true);
    expect(JSON.stringify(live)).not.toMatch(/CustomerSecretPass-NEVER-LIST/);

    const unknownAdapter = mapAdminHostingService(
      {
        ...staffManagedRow,
        provisioning_mode: 'auto',
        adapter: 'custom-panel',
      },
      '',
    );
    expect(unknownAdapter.powerLive).toBe(false);
  });

  it('searches across owner email, tenant, hostname, plan, and adapter status', () => {
    const service = mapAdminHostingService(staffManagedRow, 'buyer@example.com');
    expect(hostingServiceMatchesQuery(service, 'buyer@')).toBe(true);
    expect(hostingServiceMatchesQuery(service, '33333333-3333')).toBe(true);
    expect(hostingServiceMatchesQuery(service, 'vps-staff')).toBe(true);
    expect(hostingServiceMatchesQuery(service, 'VPS Standard')).toBe(true);
    expect(hostingServiceMatchesQuery(service, 'pune')).toBe(true);
    expect(hostingServiceMatchesQuery(service, 'missing')).toBe(false);
  });

  it('strips secret columns from raw rows and keeps the staff select explicit', () => {
    const cleaned = stripHostingPowerSecrets({
      hostname: 'vps-staff.example',
      password: FULL_PASSWORD,
      username: 'root',
      manual_setup_notes: `password: ${FULL_PASSWORD}`,
      status: 'active',
    });
    expect(cleaned.hostname).toBe('vps-staff.example');
    expect(cleaned).not.toHaveProperty('password');
    expect(cleaned).not.toHaveProperty('username');
    expect(cleaned).not.toHaveProperty('manual_setup_notes');
    expect(HOSTING_POWER_STAFF_SELECT).toMatch(/hostname|plan_name|provisioning_mode|adapter|location/);
    expect(staffPayloadLeaksSecret({ hostname: 'ok' })).toBe(false);
    expect(staffPayloadLeaksSecret({ password: FULL_PASSWORD })).toBe(true);
  });

  it('keeps empty inventory distinct from a failed load', () => {
    expect(hostingPowerInventoryEmptyCopy(false)).toMatchObject({
      title: 'No hosting services',
    });
    expect(hostingPowerInventoryEmptyCopy(false).hint).toMatch(/nothing is simulated/);
    expect(hostingPowerInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(hostingPowerInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizeHostingServices([])).toMatchObject({
      services: 0,
      staffManaged: 0,
      powerLive: 0,
    });
  });

  it('does not invent live firewall, reinstall, or telemetry', () => {
    const copy = staffHostingPowerHonestyCopy();
    expect(copy.powerLiveDefault).toBe(false);
    expect(copy.firewallLive).toBe(false);
    expect(copy.osReinstallLive).toBe(false);
    expect(copy.metricsCollected).toBe(false);
    expect(copy.detail).toMatch(/does not invent console, firewall, OS reinstall, or telemetry/);
    expect(copy.detail).not.toMatch(/cpu 0|ram 0|0%/i);
  });

  it('keeps the staff desk session-gated and inventory-only', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/hosting-power/page.tsx');
    const desk = read('app/admin/components/hosting-power-desk.tsx');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-hosting-power-inventory/);
    expect(adminRoute).toMatch(/HOSTING_POWER_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/Hosting service inventory could not be loaded/);
    expect(adminRoute).toMatch(/HOSTING_POWER_STAFF_SELECT/);
    expect(adminPage).toMatch(/HostingPowerDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(desk).toMatch(/list-hosting-power-inventory/);
    expect(desk).toMatch(/hostingPowerInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).toMatch(/powerActionAllowed|Power is not live/);
    expect(desk).not.toMatch(/Raw row JSON|CPU 0|firewallLive:\s*true/i);
    expect(desk).toMatch(/disabled=\{!powerEnabled\}/);
    expect(canPerformAdminAction('ops_admin', 'list-hosting-power-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-hosting-power-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-hosting-power-inventory')).toBe(false);
    expect(canPerformAdminAction('ops_admin', 'admin-service-power')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'admin-service-power')).toBe(false);
  });
});
