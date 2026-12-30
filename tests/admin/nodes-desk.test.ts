import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  INFRA_NODE_KEY_PRESENCE_SELECT,
  INFRA_NODE_PROBE_SELECT,
  INFRA_NODE_STAFF_SELECT,
  INFRA_NODE_STATUS_SELECT,
  maskNodeSecret,
  sanitizeStaffNodeWrite,
  staffPayloadLeaksNodeSecret,
  staffSafeNodeRow,
  stripNodeSecrets,
} from '@/lib/admin/nodesDesk';

const ROOT = process.cwd();
const FULL_SECRET = 'PVEAPIToken=root@pam!THISISAFULLNODESECRET99';

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin infrastructure nodes desk', () => {
  it('strips node secrets and omits them from staff selects', () => {
    const cleaned = stripNodeSecrets({
      name: 'mumbai-pve-1',
      api_key: FULL_SECRET,
      password: 'node-pass',
      token: 'node-token',
      status: 'online',
    });
    expect(cleaned.name).toBe('mumbai-pve-1');
    expect(cleaned).not.toHaveProperty('api_key');
    expect(cleaned).not.toHaveProperty('password');
    expect(cleaned).not.toHaveProperty('token');
    expect(INFRA_NODE_STAFF_SELECT).not.toMatch(/api_key|password|token|secret/i);
    expect(INFRA_NODE_STAFF_SELECT).toMatch(/name|provider_type|hostname|status|region/);
    expect(INFRA_NODE_PROBE_SELECT).not.toMatch(/api_key|password|token|secret/i);
    expect(INFRA_NODE_STATUS_SELECT).toBe('id, status');
    expect(INFRA_NODE_KEY_PRESENCE_SELECT).toBe('id, api_key');
  });

  it('masks presence without returning the stored key', () => {
    const row = staffSafeNodeRow(
      {
        id: '33333333-3333-4333-8333-333333333333',
        name: 'mumbai-pve-1',
        provider_type: 'proxmox',
        hostname: 'pve.internal.example',
        status: 'online',
        region: 'Mumbai',
        api_key: FULL_SECRET,
        capacity_cpu: 32,
        capacity_ram_gb: 128,
      },
      FULL_SECRET,
    );
    expect(row).not.toHaveProperty('api_key');
    expect(row.api_key_configured).toBe(true);
    expect(row.api_key_label).toBe('Configured');
    expect(row.api_key_masked).toBe('PVEA…ET99');
    expect(row.cpu_cores).toBe(32);
    expect(row.ram_gb).toBe(128);
    expect(JSON.stringify(row)).not.toMatch(/THISISAFULLNODESECRET99/);
    expect(staffPayloadLeaksNodeSecret(row)).toBe(false);
    expect(maskNodeSecret('')).toBe('');
    expect(staffSafeNodeRow({ name: 'bare' }, '').api_key_label).toBe('Not configured');
  });

  it('accepts a new key on write without echoing blank overwrites', () => {
    expect(sanitizeStaffNodeWrite({ name: 'n1', api_key: '' })).toEqual({ name: 'n1' });
    expect(sanitizeStaffNodeWrite({ name: 'n1', api_key: FULL_SECRET, password: 'nope' })).toEqual({
      name: 'n1',
      api_key: FULL_SECRET,
    });
    expect(sanitizeStaffNodeWrite({ name: 'lc', provider_type: 'local-compute' })).toEqual({
      name: 'lc',
      provider_type: 'local-compute',
      hostname: 'local',
    });
    expect(canPerformAdminAction('ops_admin', 'set-node-api-key')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'set-node-api-key')).toBe(false);
    expect(canPerformAdminAction('readonly_admin', 'get-nodes')).toBe(true);
  });

  it('keeps get-nodes and the nodes tab from returning or displaying api_key', () => {
    const route = read('app/api/admin/route.ts');
    const tab = read('app/admin/components/nodes-tab.tsx');
    const getNodes = route.slice(route.indexOf("if (action === 'get-nodes')"), route.indexOf("if (action === 'save-node')"));
    expect(getNodes).toMatch(/INFRA_NODE_STAFF_SELECT/);
    expect(getNodes).toMatch(/staffSafeNodeRow/);
    expect(getNodes).not.toMatch(/resilientList\(supabaseAdmin, 'infrastructure_nodes'/);
    expect(tab).toMatch(/Configured/);
    expect(tab).toMatch(/Not configured/);
    expect(tab).toMatch(/setEditing\(\{ \.\.\.node, api_key: '' \}\)/);
    expect(tab).not.toMatch(/value=\{editing\.api_key \|\| node\.api_key/);
  });
});
