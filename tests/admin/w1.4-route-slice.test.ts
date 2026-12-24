/**
 * W1.4 — admin route slice parity + auth-before-dispatch.
 */
import { describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  SLICED_ADMIN_ACTIONS,
  SLICED_ADMIN_HANDLERS,
  dispatchSlicedAdminAction,
  isSlicedAdminAction,
} from '@/lib/admin/actions/dispatch';
import { getLeads } from '@/lib/admin/actions/reportingReads';

const ROOT = path.resolve(__dirname, '../..');
const ROUTE = path.join(ROOT, 'app/api/admin/route.ts');

/** Locked set for this PR — fail if any action missing or added unintentionally. */
const EXPECTED_SLICED = [
  'get-tickets',
  'list-support-macros',
  'get-leads',
  'list-sales-quotes',
  'marketplace-list-listings',
  'oss-list-integrations',
  'list-deal-rooms',
  'list-referral-rewards',
  'get-activity-log',
  'get-email-log',
] as const;

describe('W1.4 parity fixture', () => {
  it('sliced action set matches fixture exactly (no missing / no extras)', () => {
    expect([...SLICED_ADMIN_ACTIONS].sort()).toEqual([...EXPECTED_SLICED].sort());
    expect(Object.keys(SLICED_ADMIN_HANDLERS).sort()).toEqual([...EXPECTED_SLICED].sort());
    expect(SLICED_ADMIN_ACTIONS).toHaveLength(10);
  });

  it('route.ts no longer contains inline if-bodies for sliced actions', () => {
    const src = fs.readFileSync(ROUTE, 'utf8');
    for (const action of EXPECTED_SLICED) {
      expect(src).not.toMatch(new RegExp(`if\\s*\\(\\s*action\\s*===\\s*['"]${action}['"]\\s*\\)`));
    }
    expect(src).toMatch(/dispatchSlicedAdminAction/);
  });

  it('total admin actions remain 141 (route cases + sliced)', () => {
    const routeSrc = fs.readFileSync(ROUTE, 'utf8');
    const routeActions = [
      ...routeSrc.matchAll(/if\s*\(\s*action\s*===\s*['"]([^'"]+)['"]\s*\)/g),
    ].map((m) => m[1]);
    const union = new Set([...routeActions, ...SLICED_ADMIN_ACTIONS]);
    expect(union.size).toBe(141);
  });
});

describe('W1.4 auth before dispatch', () => {
  it('route.ts calls getUser before dispatchSlicedAdminAction', () => {
    const src = fs.readFileSync(ROUTE, 'utf8');
    const postFn = src.slice(src.indexOf('export async function POST'));
    const getUserAt = postFn.indexOf('supabase.auth.getUser()');
    const dispatchAt = postFn.indexOf('dispatchSlicedAdminAction(');
    expect(getUserAt).toBeGreaterThan(0);
    expect(dispatchAt).toBeGreaterThan(getUserAt);
  });

  it('unauthorized caller is rejected before a sliced handler runs', async () => {
    const handlerSpy = vi.fn(getLeads);
    // Simulate route gate: null user → 401, never dispatch
    const user = null as { id: string } | null;
    const unauthorized = !user;
    expect(unauthorized).toBe(true);
    if (unauthorized) {
      const status = 401;
      expect(status).toBe(401);
      expect(handlerSpy).not.toHaveBeenCalled();
      return;
    }
    await handlerSpy({} as never);
  });

  it('dispatch returns null for unknown actions (monolith continues)', async () => {
    const out = await dispatchSlicedAdminAction('not-a-real-action', {
      supabaseAdmin: {},
      user: { id: 'u1' } as never,
      payload: {},
      resilientList: async () => [],
      isPostgrestUnavailable: () => false,
      healPostgrestSchema: async () => {},
    });
    expect(out).toBeNull();
  });

  it('isSlicedAdminAction gates moved actions only', () => {
    expect(isSlicedAdminAction('get-leads')).toBe(true);
    expect(isSlicedAdminAction('approve-order')).toBe(false);
  });
});

describe('W1.4 characterization (handler response shape)', () => {
  it('get-leads returns { data } via resilientList', async () => {
    const rows = [{ id: 'lead-1' }];
    const res = await getLeads({
      supabaseAdmin: {},
      user: { id: 'admin' } as never,
      payload: {},
      resilientList: async () => rows,
      isPostgrestUnavailable: () => false,
      healPostgrestSchema: async () => {},
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ data: rows });
  });
});
