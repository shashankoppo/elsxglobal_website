import { SPECIALISTS } from './specialists';
import { getCapacitySnapshot } from './capacity';
import { getAutonomyPolicy, listAutonomyModes, type AutonomyMode } from './autonomy';
import { resolveLiveModelPool } from './model-pool';
import { createClient } from '@supabase/supabase-js';

export type AgentControlPlaneSnapshot = {
  generatedAt: string;
  autonomy: ReturnType<typeof getAutonomyPolicy>;
  modes: ReturnType<typeof listAutonomyModes>;
  capacity: ReturnType<typeof getCapacitySnapshot>;
  specialists: Array<{
    id: string;
    label: string;
    personas: string[];
    preferredTools: string[];
  }>;
  modelAttempts: string[];
  inventory: {
    providers: number;
    operational: number;
    table: string;
  };
  surfaces: {
    stream: string;
    sessionChat: string;
    agentsApi: string;
    openaiCompat: string;
    mcp: string;
    mcpTool: string;
    approvals: string;
  };
  honesty: string[];
};

async function inventoryCounts(): Promise<{ providers: number; operational: number }> {
  try {
    const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return { providers: 0, operational: 0 };
    const sb = createClient(url, key);
    const { data } = await sb
      .from('cloud_ai_providers')
      .select('status')
      .eq('tenant_id', 'platform')
      .limit(200);
    const rows = data || [];
    const operational = rows.filter((r) =>
      ['operational', 'active'].includes(String(r.status || '').toLowerCase())
    ).length;
    return { providers: rows.length, operational };
  } catch {
    return { providers: 0, operational: 0 };
  }
}

/** Single snapshot for Admin AI Gateway · Autonomy tab + GET /api/v1/agents enrichment. */
export async function getAgentControlPlane(opts?: {
  preferredModel?: string;
}): Promise<AgentControlPlaneSnapshot> {
  const [modelAttempts, inventory] = await Promise.all([
    resolveLiveModelPool(opts?.preferredModel),
    inventoryCounts(),
  ]);

  return {
    generatedAt: new Date().toISOString(),
    autonomy: getAutonomyPolicy(),
    modes: listAutonomyModes(),
    capacity: getCapacitySnapshot(),
    specialists: SPECIALISTS.map((s) => ({
      id: s.id,
      label: s.label,
      personas: [...s.personas],
      preferredTools: [...s.preferredTools],
    })),
    modelAttempts,
    inventory: {
      ...inventory,
      table: 'cloud_ai_providers',
    },
    surfaces: {
      stream: '/api/assistant/chat/stream',
      sessionChat: '/api/assistant/chat',
      agentsApi: '/api/v1/agents',
      openaiCompat: '/api/v1/ai/chat/completions',
      mcp: '/api/action-gateway/mcp',
      mcpTool: 'vaulthost_agent_run',
      approvals: '/admin/approval-queue/',
    },
    honesty: [
      'Capacity is process-local concurrency — not a global PoP map.',
      'Autonomy never bypasses Action Gateway dual-control for Tier 2/3.',
      'Empty inventory means empty — Sync after LiteLLM Probe succeeds.',
      'ISO 27001-aligned processes; PCI via Razorpay — no invented certifications.',
    ],
  };
}

export type { AutonomyMode };
