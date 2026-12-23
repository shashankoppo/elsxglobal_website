/**
 * PR-B — Action Gateway write-path policy (documented + enforceable helpers).
 *
 * Tier-1 (auto-approved, audit-logged): low-risk customer writes that must still
 * leave an AG audit trail when routed through processActionIntent.
 * Hybrid assistant writes still insert directly, then emit recordAuditLog.
 * Full processActionIntent routing remains inventoried until migrated.
 */

export type WritePathTier = 0 | 1 | 2 | 3;

export interface WritePathEntry {
  /** Logical action name */
  action: string;
  /** Module / domain */
  domain: 'support' | 'marketing' | 'memory' | 'billing' | 'ai' | 'ops';
  tier: WritePathTier;
  /** Current code path (honest) */
  currentPath: 'action_gateway' | 'direct_insert' | 'hybrid';
  fileHint: string;
  note: string;
}

/** Inventory of side-effect writes that should converge on AG. */
export const WRITE_PATH_INVENTORY: readonly WritePathEntry[] = [
  {
    action: 'support.create_ticket',
    domain: 'support',
    tier: 1,
    currentPath: 'hybrid',
    fileHint: 'lib/ai/assistant/tools/portal.ts',
    note: 'open_support_ticket inserts support_tickets, then recordAuditLog. Full processActionIntent still pending (Tier-1 confirmation UX).',
  },
  {
    action: 'marketing.create_lead',
    domain: 'marketing',
    tier: 1,
    currentPath: 'hybrid',
    fileHint: 'lib/ai/assistant/tools/marketing.ts',
    note: 'leads.insert (+ optional Odoo), then recordAuditLog. Full processActionIntent still pending.',
  },
  {
    action: 'memory.upsert_fact',
    domain: 'memory',
    tier: 1,
    currentPath: 'hybrid',
    fileHint: 'lib/ai/agents/memory.ts',
    note: 'assistant_memory_facts upsert, then recordAuditLog. Session-scoped.',
  },
  {
    action: 'ai_gateway.chat',
    domain: 'ai',
    tier: 0,
    currentPath: 'action_gateway',
    fileHint: 'lib/modules/intelligence/handlerRegistry.ts',
    note: 'Already routed via processActionIntent.',
  },
  {
    action: 'ai_gateway.agent_run',
    domain: 'ai',
    tier: 0,
    currentPath: 'action_gateway',
    fileHint: 'lib/modules/intelligence/handlerRegistry.ts',
    note: 'Already routed via processActionIntent.',
  },
] as const;

export function listDirectInsertWritePaths(): WritePathEntry[] {
  return WRITE_PATH_INVENTORY.filter((e) => e.currentPath === 'direct_insert');
}

export function assertWritePathDocumented(action: string): boolean {
  return WRITE_PATH_INVENTORY.some((e) => e.action === action);
}
