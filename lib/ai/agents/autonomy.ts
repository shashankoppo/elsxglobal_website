/**
 * VaultHost agent autonomy policy — honest modes, not fake "AGI autopilot".
 *
 * observe  → answer only from grounding / contact (no tools that mutate)
 * assist   → read tools + KB; no MCP mutations
 * propose  → can call MCP; mutations stay Action-Gateway pending_approval
 * execute_gated → admin mesh; Tier 2/3 still dual-control via Action Gateway
 *
 * Never claim unsupervised planet-scale autonomy. Dual-control is the product.
 */

export type AutonomyMode = 'observe' | 'assist' | 'propose' | 'execute_gated';

export type AutonomyPolicy = {
  mode: AutonomyMode;
  label: string;
  summary: string;
  allowsReadTools: boolean;
  allowsWriteTools: boolean;
  allowsMcp: boolean;
  mutationsRequireApproval: boolean;
  maxToolRoundsHint: number;
};

const POLICIES: Record<AutonomyMode, Omit<AutonomyPolicy, 'mode'>> = {
  observe: {
    label: 'Observe',
    summary: 'Grounded answers only — no tool side effects.',
    allowsReadTools: false,
    allowsWriteTools: false,
    allowsMcp: false,
    mutationsRequireApproval: true,
    maxToolRoundsHint: 1,
  },
  assist: {
    label: 'Assist',
    summary: 'KB / plans / contact / inventory, plus ticket and lead writes. Cloud mutations stay off.',
    allowsReadTools: true,
    allowsWriteTools: true,
    allowsMcp: false,
    mutationsRequireApproval: true,
    maxToolRoundsHint: 3,
  },
  propose: {
    label: 'Propose',
    summary: 'MCP reads allowed; cloud mutations return pending_approval for staff.',
    allowsReadTools: true,
    allowsWriteTools: true,
    allowsMcp: true,
    mutationsRequireApproval: true,
    maxToolRoundsHint: 4,
  },
  execute_gated: {
    label: 'Execute (gated)',
    summary: 'Admin mesh + Action Gateway. Tier 2/3 still need human approval.',
    allowsReadTools: true,
    allowsWriteTools: true,
    allowsMcp: true,
    mutationsRequireApproval: true,
    maxToolRoundsHint: 4,
  },
};

let runtimeMode: AutonomyMode | null = null;

function parseMode(raw: unknown): AutonomyMode | null {
  const m = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/-/g, '_');
  if (m === 'observe' || m === 'assist' || m === 'propose' || m === 'execute_gated') return m;
  if (m === 'execute' || m === 'gated') return 'execute_gated';
  return null;
}

/** Process override (admin set) wins over env AGENT_AUTONOMY_MODE (default assist). */
export function getAutonomyMode(): AutonomyMode {
  if (runtimeMode) return runtimeMode;
  return parseMode(process.env.AGENT_AUTONOMY_MODE) || 'assist';
}

async function persistAutonomyMode(mode: AutonomyMode): Promise<void> {
  try {
    const { getServiceRoleClient } = await import('@/lib/supabase/service-role');
    const sb = getServiceRoleClient();
    await sb.from('provisioning_settings').upsert(
      { id: 1, agent_autonomy_mode: mode },
      { onConflict: 'id' }
    );
  } catch {
    /* non-fatal — in-memory still applies for this process */
  }
}

/** Load persisted mode from provisioning_settings into process memory. */
export async function hydrateAutonomyModeFromDb(): Promise<AutonomyMode> {
  try {
    const { getServiceRoleClient } = await import('@/lib/supabase/service-role');
    const sb = getServiceRoleClient();
    const { data } = await sb
      .from('provisioning_settings')
      .select('agent_autonomy_mode')
      .eq('id', 1)
      .maybeSingle();
    const parsed = parseMode(
      (data as { agent_autonomy_mode?: string } | null)?.agent_autonomy_mode
    );
    if (parsed) runtimeMode = parsed;
  } catch {
    /* keep env/default */
  }
  return getAutonomyMode();
}

export async function setAutonomyMode(mode: AutonomyMode): Promise<AutonomyPolicy> {
  runtimeMode = mode;
  await persistAutonomyMode(mode);
  return getAutonomyPolicy();
}

export function getAutonomyPolicy(mode?: AutonomyMode): AutonomyPolicy {
  const m = mode || getAutonomyMode();
  return { mode: m, ...POLICIES[m] };
}

export function listAutonomyModes(): AutonomyPolicy[] {
  return (Object.keys(POLICIES) as AutonomyMode[]).map((mode) => getAutonomyPolicy(mode));
}

/** Tools safe in observe/assist when read tools are allowed. */
export const AUTONOMY_READ_TOOLS = new Set([
  'search_knowledge',
  'get_contact',
  'list_public_plans',
  'list_platform_sops',
  'list_my_orders',
  'list_my_invoices',
  'list_my_services',
  'search_support_macros',
  'list_admin_desks',
  'find_admin_desk',
  'list_open_tickets',
  'list_recent_orders',
  'get_ops_snapshot',
  'list_recent_leads',
  'probe_litellm',
  'list_product_routes',
]);

export const AUTONOMY_WRITE_TOOLS = new Set([
  'open_support_ticket',
  'capture_consultation_lead',
]);

/**
 * Filter OpenAI tool definitions for the active autonomy mode.
 * MCP attachments are controlled separately by allowsMcp.
 */
export function filterToolsForAutonomy(
  names: string[],
  policy: AutonomyPolicy = getAutonomyPolicy()
): string[] {
  if (!policy.allowsReadTools && !policy.allowsWriteTools) {
    return names.filter((n) => n === 'search_knowledge' || n === 'get_contact');
  }
  return names.filter((n) => {
    if (AUTONOMY_WRITE_TOOLS.has(n)) return policy.allowsWriteTools;
    if (AUTONOMY_READ_TOOLS.has(n)) return policy.allowsReadTools;
    // Unknown / MCP names — only when MCP plane is on
    if (n.startsWith('vaulthost_')) return policy.allowsMcp;
    return policy.allowsReadTools;
  });
}
