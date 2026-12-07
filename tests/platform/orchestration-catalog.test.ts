import { describe, it, expect } from 'vitest';
import { buildOrchestrationCatalog, API_CAPABILITIES } from '@/lib/platform/orchestration-catalog';
import { VAULTHOST_MCP_TOOLS } from '@/lib/mcp/server';

describe('Orchestration catalog (API-first + MCP sync)', () => {
  it('exposes all registered MCP tools', () => {
    const catalog = buildOrchestrationCatalog();
    expect(catalog.apiFirst).toBe(true);
    expect(catalog.mcp.toolCount).toBe(VAULTHOST_MCP_TOOLS.length);
    expect(catalog.mcp.methods).toEqual(
      expect.arrayContaining(['initialize', 'ping', 'tools/list', 'tools/call'])
    );
  });

  it('keeps MCP↔HTTP capability map in sync (allowlisted exceptions only)', () => {
    const catalog = buildOrchestrationCatalog();
    expect(catalog.sync.ok).toBe(true);
    const allowed = new Set(['vaulthost_billing_query', 'vaulthost_domain_manage']);
    for (const name of catalog.sync.mcpToolsMissingHttpMapping) {
      expect(allowed.has(name)).toBe(true);
    }
  });

  it('maps cloud MCP tools to real /api/cloud paths', () => {
    const dns = API_CAPABILITIES.find((c) => c.mcpTool === 'vaulthost_dns_manage');
    expect(dns?.path).toBe('/api/cloud/dns');
    const workers = API_CAPABILITIES.find((c) => c.mcpTool === 'vaulthost_workers_deploy');
    expect(workers?.path).toBe('/api/cloud/workers');
  });

  it('includes billing and gateway control-plane endpoints', () => {
    const paths = API_CAPABILITIES.map((c) => c.path);
    expect(paths).toContain('/api/action-gateway/mcp');
    expect(paths).toContain('/api/checkout/create');
    expect(paths).toContain('/api/webhooks/razorpay');
    expect(paths).toContain('/api/platform/catalog');
    expect(paths).toContain('/api/platform/meter');
  });

  it('embeds orchestration plane honesty summary', () => {
    const catalog = buildOrchestrationCatalog();
    expect(catalog.plane.mode).toMatch(/manual|auto/);
    expect(catalog.plane.lifecycle.claimRpc).toBe('claim_order_for_fulfillment');
    expect(catalog.plane.honesty).toMatch(/not AWS\/GCP\/Cloudflare/i);
  });
});
