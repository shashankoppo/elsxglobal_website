/**
 * Live Postgres proof: Tier-1 confirmation tokens persist when TEST_DB_GUARD=1.
 */
import crypto from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { assertTestDbGuard } from '../helpers/testDbGuard';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import type { ActionIntent } from '@/lib/action-gateway/types';

let client: pg.Client;

describe('Action Gateway DB persistence', () => {
  beforeAll(async () => {
    const url = assertTestDbGuard();
    client = new pg.Client({ connectionString: url });
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
  });

  it('stores a confirmation token in action_gateway_confirmation_tokens', async () => {
    const intent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: {
        id: 'usr_harness_ag',
        type: 'user',
        tenantId: 'ten_harness_ag',
        roles: ['admin'],
      },
      targetService: 'dns',
      actionVerb: 'create_record',
      resourceUri: 'dns://harness.example',
      parameters: { name: 'www' },
      idempotencyKey: `harness_ag_${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
    };

    const result = await processActionIntent(intent);
    expect(result.status).toBe('require_confirmation');
    const token = result.diffPreview?.confirmationToken;
    expect(token).toBeTruthy();

    const row = await client.query(
      `SELECT token, intent_id FROM public.action_gateway_confirmation_tokens WHERE token = $1`,
      [token]
    );
    expect(row.rowCount).toBe(1);
    expect(row.rows[0].intent_id).toBe(intent.intentId);
  });
});
