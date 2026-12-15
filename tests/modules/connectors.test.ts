import { describe, expect, it } from 'vitest';
import {
  CONNECTOR_REGISTRY,
  connectorSupports,
  getConnector,
  listConnectors,
} from '@/lib/modules/connectors';

describe('Universal Connector Registry', () => {
  it('registers Proxmox and Hestia as real with create capability', () => {
    expect(getConnector('proxmox')?.status).toBe('real');
    expect(connectorSupports('proxmox', 'supportsCreate')).toBe(true);
    expect(getConnector('hestiacp')?.status).toBe('real');
  });

  it('excludes Mixpanel (competitor) and keeps RHEL / ISP as later', () => {
    expect(getConnector('mixpanel')).toBeUndefined();
    expect(getConnector('vaultanalytics')?.status).toBe('real');
    expect(getConnector('rhel-ansible')?.status).toBe('later');
    expect(getConnector('isp-radius-netflow')?.status).toBe('later');
  });

  it('filters by family', () => {
    const analytics = listConnectors({ family: 'analytics' });
    expect(analytics.some((c) => c.id === 'vaultanalytics')).toBe(true);
    expect(analytics.every((c) => c.family === 'analytics')).toBe(true);
  });

  it('has unique ids', () => {
    const ids = CONNECTOR_REGISTRY.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
