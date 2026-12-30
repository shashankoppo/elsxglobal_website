import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ProvisioningEngine } from '@/lib/provisioning/ProvisioningEngine';
import { LocalComputeAdapter } from '@/lib/provisioning';
import { sanitizeStaffNodeWrite } from '@/lib/admin/nodesDesk';
import {
  canonicalAdapterId,
  isLocalComputeProvider,
  nodeIsEligibleForAutoFulfill,
  pickProvisionNode,
} from '@/lib/provisioning/nodeSelect';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('local Docker compute node selection', () => {
  it('registers LocalComputeAdapter for local-compute, local, and docker', () => {
    expect(ProvisioningEngine.getAdapter('vps', 'local-compute')).toBeInstanceOf(LocalComputeAdapter);
    expect(ProvisioningEngine.getAdapter('vps', 'docker')).toBeInstanceOf(LocalComputeAdapter);
    expect(ProvisioningEngine.getAdapter('cloud', 'local')).toBeInstanceOf(LocalComputeAdapter);
    expect(ProvisioningEngine.getAdapter('vps', undefined, { default_vps_adapter: 'local-compute' }).id).toBe(
      'local-compute',
    );
    expect(read('lib/provisioning/index.ts')).toMatch(/export \{ LocalComputeAdapter \}/);
  });

  it('accepts local-compute and docker on staff node writes', () => {
    expect(sanitizeStaffNodeWrite({ name: 'docker-1', provider_type: 'Docker', hostname: '' })).toEqual({
      name: 'docker-1',
      provider_type: 'docker',
      hostname: 'local',
    });
    expect(
      sanitizeStaffNodeWrite({ name: 'lc-1', provider_type: 'local-compute', hostname: 'compute-agent' }),
    ).toMatchObject({ provider_type: 'local-compute', hostname: 'compute-agent' });
    expect(isLocalComputeProvider('local-compute')).toBe(true);
    expect(canonicalAdapterId('docker')).toBe('local-compute');
  });

  it('picks an online local-compute node for auto fulfillment', () => {
    const picked = pickProvisionNode(
      [
        { id: 'n-power', provider_type: 'powerdns', status: 'online' },
        { id: 'n-local', provider_type: 'local-compute', status: 'online' },
      ],
      'proxmox',
    );
    expect(picked?.id).toBe('n-local');
    expect(nodeIsEligibleForAutoFulfill({ provider_type: 'docker', status: 'online' })).toBe(true);
    expect(nodeIsEligibleForAutoFulfill({ provider_type: 'proxmox', status: 'online' })).toBe(false);
  });

  it('prefers a matching default adapter node when one is healthy', () => {
    const picked = pickProvisionNode(
      [
        { id: 'n-pve', provider_type: 'proxmox', status: 'active' },
        { id: 'n-local', provider_type: 'docker', status: 'active' },
      ],
      'proxmox',
    );
    expect(picked?.id).toBe('n-pve');
  });

  it('probes local compute through the compute agent, not a generic HTTPS ping', () => {
    const route = read('app/api/admin/route.ts');
    const probe = route.slice(
      route.indexOf("if (action === 'test-node-connection')"),
      route.indexOf("if (action === 'bulk-update-orders')"),
    );
    expect(probe).toMatch(/isLocalComputeProvider/);
    expect(probe).toMatch(/probeComputeAgent/);
    const save = route.slice(route.indexOf("if (action === 'save-node')"), route.indexOf("if (action === 'set-node-api-key')"));
    expect(save).toMatch(/sanitizeStaffNodeWrite/);
    expect(save).not.toMatch(/unknown provider|invalid provider/i);
  });

  it('lets the nodes desk select and reload local Docker compute', () => {
    const tab = read('app/admin/components/nodes-tab.tsx');
    expect(tab).toMatch(/value="local-compute"/);
    expect(tab).toMatch(/value="docker"/);
    expect(tab).toMatch(/providerLabel\(node\.provider_type\)/);
    expect(tab).toMatch(/provider_type: editing\.provider_type/);
  });
});
