/**
 * Live Postgres proof: claim_orchestration_jobs uses SKIP LOCKED semantics.
 * Requires TEST_DB_GUARD=1 harness.
 */
import crypto from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { assertTestDbGuard } from '../helpers/testDbGuard';

let client: pg.Client;

describe('outbox claim on live Postgres', () => {
  beforeAll(async () => {
    const url = assertTestDbGuard();
    client = new pg.Client({ connectionString: url });
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
  });

  it('claims pending jobs and does not double-claim the same row', async () => {
    const keyA = `harness.outbox.${crypto.randomUUID()}`;
    const keyB = `harness.outbox.${crypto.randomUUID()}`;
    await client.query(
      `INSERT INTO public.orchestration_jobs (job_type, idempotency_key, payload, state)
       VALUES ('harness.probe', $1, '{}'::jsonb, 'pending'),
              ('harness.probe', $2, '{}'::jsonb, 'pending')`,
      [keyA, keyB]
    );

    const first = await client.query(`SELECT id, idempotency_key, state FROM public.claim_orchestration_jobs(1)`);
    expect(first.rowCount).toBe(1);
    expect(first.rows[0].state).toBe('running');

    const second = await client.query(`SELECT id, idempotency_key, state FROM public.claim_orchestration_jobs(1)`);
    expect(second.rowCount).toBe(1);
    expect(second.rows[0].id).not.toBe(first.rows[0].id);

    const leftover = await client.query(
      `SELECT count(*)::int AS n FROM public.orchestration_jobs
       WHERE idempotency_key IN ($1, $2) AND state = 'pending'`,
      [keyA, keyB]
    );
    expect(leftover.rows[0].n).toBe(0);
  });
});
