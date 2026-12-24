import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  SERVICES_REVEAL_SELECT,
  SERVICES_STAFF_SELECT,
  mapRevealedCredentials,
  mapStaffServiceListRow,
  staffServicesPayloadLeaksSecret,
  stripServicesSecrets,
} from '@/lib/admin/servicesDesk';

const ROOT = process.cwd();
const FULL_PASSWORD = 'CustomerSecretPass-NEVER-LIST';

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

const leakyRow = {
  id: '11111111-1111-4111-8111-111111111111',
  user_id: '22222222-2222-4222-8222-222222222222',
  order_id: '33333333-3333-4333-8333-333333333333',
  plan_id: 'vps-standard',
  plan_name: 'VPS Standard',
  hostname: 'vps-staff.example',
  status: 'pending_provisioning',
  setup_status: 'awaiting_credentials',
  provisioning_mode: 'manual',
  location: 'pune',
  password: FULL_PASSWORD,
  username: 'root',
  ssh_public_key: 'ssh-ed25519 AAAA',
  manual_setup_notes: `password: ${FULL_PASSWORD}`,
  created_at: '2026-12-01T00:00:00.000Z',
};

describe('admin services credential desk', () => {
  it('maps list rows without passwords and keeps credential pending flags', () => {
    const service = mapStaffServiceListRow(leakyRow, {
      customer_email: 'owner@example.com',
      customer_user_id: leakyRow.user_id,
    });
    expect(service.hostname).toBe('vps-staff.example');
    expect(service.plan_name).toBe('VPS Standard');
    expect(service.customer_email).toBe('owner@example.com');
    expect(service.status).toBe('pending_provisioning');
    expect(service.credential_pending).toBe(true);
    expect(service.credential_delivered).toBe(false);
    expect(String(service.credential_label)).toMatch(/Waiting for staff to deliver credentials/);
    expect(JSON.stringify(service)).not.toMatch(/CustomerSecretPass-NEVER-LIST|"password"|manual_setup_notes/i);
    expect(service).not.toHaveProperty('password');
    expect(service).not.toHaveProperty('username');
    expect(service).not.toHaveProperty('manual_setup_notes');
    expect(service).not.toHaveProperty('ssh_public_key');
  });

  it('strips secret columns and keeps the staff select explicit', () => {
    const cleaned = stripServicesSecrets({
      hostname: 'vps-staff.example',
      password: FULL_PASSWORD,
      username: 'root',
      manual_setup_notes: `password: ${FULL_PASSWORD}`,
      ssh_public_key: 'ssh-ed25519 AAAA',
      status: 'active',
    });
    expect(cleaned.hostname).toBe('vps-staff.example');
    expect(cleaned).not.toHaveProperty('password');
    expect(cleaned).not.toHaveProperty('username');
    expect(cleaned).not.toHaveProperty('manual_setup_notes');
    expect(SERVICES_STAFF_SELECT).toMatch(/hostname|plan_name|status|setup_status|user_id/);
    expect(SERVICES_STAFF_SELECT).not.toMatch(/password|username|manual_setup_notes|ssh_public_key/);
    expect(SERVICES_REVEAL_SELECT).toMatch(/password|username|manual_setup_notes/);
    expect(staffServicesPayloadLeaksSecret({ hostname: 'ok' })).toBe(false);
    expect(staffServicesPayloadLeaksSecret({ password: FULL_PASSWORD })).toBe(true);
  });

  it('keeps reveal mapping on the dedicated staff path', () => {
    const revealed = mapRevealedCredentials(leakyRow);
    expect(revealed.password).toBe(FULL_PASSWORD);
    expect(revealed.username).toBe('root');
  });

  it('keeps the services desk on list without secrets and reveal on demand', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const desk = read('app/admin/components/tickets-users-tab.tsx');
    const servicesPage = read('app/admin/services/page.tsx');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/SERVICES_STAFF_SELECT/);
    expect(adminRoute).toMatch(/reveal-service-credentials/);
    expect(adminRoute).toMatch(/deliver-credentials/);
    expect(adminRoute).not.toMatch(/list-services[\s\S]{0,400}resilientList\(supabaseAdmin, 'hosting_services'/);
    expect(servicesPage).toMatch(/ServicesTab/);
    expect(desk).toMatch(/list-services/);
    expect(desk).toMatch(/reveal-service-credentials/);
    expect(desk).toMatch(/deliver-credentials/);
    expect(desk).not.toMatch(/setEditingService\(service\)/);
    expect(canPerformAdminAction('ops_admin', 'list-services')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-services')).toBe(true);
    expect(canPerformAdminAction('none', 'list-services')).toBe(false);
    expect(canPerformAdminAction('ops_admin', 'deliver-credentials')).toBe(true);
    expect(canPerformAdminAction('ops_admin', 'reveal-service-credentials')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'deliver-credentials')).toBe(false);
    expect(canPerformAdminAction('readonly_admin', 'reveal-service-credentials')).toBe(false);
    expect(canPerformAdminAction('billing_admin', 'reveal-service-credentials')).toBe(false);
  });
});
