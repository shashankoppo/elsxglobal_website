import crypto from 'crypto';
import { recordAuditLog } from '@/lib/action-gateway/audit-logger';

/**
 * Hybrid AG trail for assistant writes that still insert directly.
 * Failures never block the customer-facing write.
 */
export async function auditAssistantDirectWrite(input: {
  userId: string | null;
  email?: string | null;
  actionVerb: string;
  resourceUri: string;
  after?: Record<string, unknown> | null;
}): Promise<void> {
  try {
    await recordAuditLog({
      actor: {
        id: input.userId || 'anonymous-assistant',
        type: 'ai_agent',
        tenantId: input.userId || 'public',
        email: input.email || undefined,
        roles: [],
      },
      intentId: crypto.randomUUID(),
      targetService: 'platform',
      actionVerb: input.actionVerb,
      resourceUri: input.resourceUri,
      riskTier: 1,
      outcome: 'executed',
      diff: { before: null, after: input.after || null },
    });
  } catch {
    /* audit must not fail the write */
  }
}
