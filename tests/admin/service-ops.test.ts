import { describe, expect, it } from 'vitest';
import { runAdminServiceCommand } from '@/lib/admin/serviceOps';

function mockAdmin(service: Record<string, unknown> | null, opts?: { updateError?: boolean; snapError?: boolean }) {
  const updates: Record<string, unknown>[] = [];
  const snaps: Record<string, unknown>[] = [];
  return {
    updates,
    snaps,
    from(table: string) {
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () => ({ data: table === 'hosting_services' ? service : null, error: null }),
              };
            },
          };
        },
        update(row: Record<string, unknown>) {
          updates.push(row);
          return {
            eq: async () => ({ error: opts?.updateError ? { message: 'fail' } : null }),
          };
        },
        insert(row: Record<string, unknown>) {
          snaps.push(row);
          return Promise.resolve({ error: opts?.snapError ? { message: 'fail' } : null });
        },
      };
    },
  };
}

describe('admin service commands', () => {
  it('refuses power on pending provisioning', async () => {
    const admin = mockAdmin({
      id: 'svc-1',
      user_id: 'u1',
      status: 'pending_provisioning',
      provisioning_mode: 'manual',
    });
    const result = await runAdminServiceCommand(admin, { serviceId: 'svc-1', command: 'snapshot' });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(409);
  });

  it('records a snapshot for a manual host instead of faking hypervisor success', async () => {
    const admin = mockAdmin({
      id: 'svc-2',
      user_id: 'u1',
      status: 'active',
      provisioning_mode: 'manual',
    });
    const result = await runAdminServiceCommand(admin, { serviceId: 'svc-2', command: 'snapshot' });
    expect(result.ok).toBe(true);
    expect(result.applied).toBe('record');
    expect(result.message).toMatch(/manual fulfillment/);
    expect(admin.snaps).toHaveLength(1);
  });

  it('suspends a manual host on the record', async () => {
    const admin = mockAdmin({
      id: 'svc-3',
      user_id: 'u1',
      status: 'active',
      provisioning_mode: 'manual',
    });
    const result = await runAdminServiceCommand(admin, { serviceId: 'svc-3', command: 'suspend' });
    expect(result.ok).toBe(true);
    expect(result.serviceStatus).toBe('suspended');
    expect(admin.updates[0]?.status).toBe('suspended');
  });
});
