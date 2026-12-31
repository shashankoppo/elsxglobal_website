export const dynamic = 'force-dynamic';

import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { withDeskEvents } from '@/lib/bus/wrapDesk';
import { resolveMailTransportReady } from '@/lib/mail';
import {
  createAlertRule,
  deleteAlertRule,
  evaluateAlertRulesForUser,
  listAlertRules,
  parseAlertRuleInput,
  setAlertRuleEnabled,
} from '@/lib/alerts';

async function deskGet() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
  }

  const listed = await listAlertRules(session, data.user.id);
  if (listed.error) {
    return err('ALERTS', listed.missingTable ? 'Alert rules store is not available yet' : listed.error, {
      status: listed.missingTable ? 503 : 500,
    });
  }

  const evaluation = await evaluateAlertRulesForUser(session, data.user.id, data.user.email || null);
  const refreshed = evaluation.fired > 0 ? await listAlertRules(session, data.user.id) : listed;
  let mailReady = false;
  try {
    mailReady = await resolveMailTransportReady();
  } catch {
    mailReady = false;
  }

  return ok({
    rules: refreshed.rules,
    mailReady,
    evaluation: {
      evaluated: evaluation.evaluated,
      fired: evaluation.fired,
      skipped: evaluation.skipped,
      unavailable: evaluation.unavailable,
    },
    honesty:
      'Rules evaluate stored usage_records and notifications for this account. Last fire stays empty until a rule evaluates true. This is not CloudWatch.',
  });
}

async function deskPost(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return err('BAD_REQUEST', 'Invalid JSON', { status: 400 });
  }

  if (body.last_fired_at != null) {
    return err('BAD_REQUEST', 'Last fire is written only after evaluation', { status: 400 });
  }

  const parsed = parseAlertRuleInput(body);
  if (!parsed.ok) return err('BAD_REQUEST', parsed.error, { status: 400 });

  const created = await createAlertRule(session, data.user.id, parsed.value);
  if (created.error || !created.rule) {
    return err('ALERTS', created.error || 'Alert rule could not be saved', { status: 500 });
  }

  await evaluateAlertRulesForUser(session, data.user.id, data.user.email || null);
  const listed = await listAlertRules(session, data.user.id);
  const rule = listed.rules.find((row) => row.id === created.rule?.id) || created.rule;
  return ok({ rule });
}

async function deskPatch(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return err('BAD_REQUEST', 'Invalid JSON', { status: 400 });
  }

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!id) return err('BAD_REQUEST', 'id is required', { status: 400 });
  if (typeof body.enabled !== 'boolean') {
    return err('BAD_REQUEST', 'enabled must be true or false', { status: 400 });
  }
  if (body.last_fired_at != null) {
    return err('BAD_REQUEST', 'Last fire is written only after evaluation', { status: 400 });
  }

  const updated = await setAlertRuleEnabled(session, data.user.id, id, body.enabled);
  if (updated.error || !updated.rule) {
    const status = updated.error === 'Alert rule was not found' ? 404 : 500;
    return err('ALERTS', updated.error || 'Alert rule could not be updated', { status });
  }
  return ok({ rule: updated.rule });
}

async function deskDelete(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
  }

  const url = new URL(request.url);
  let id = url.searchParams.get('id') || '';
  if (!id) {
    try {
      const body = (await request.json()) as Record<string, unknown>;
      id = typeof body.id === 'string' ? body.id.trim() : '';
    } catch {
      id = '';
    }
  }
  if (!id) return err('BAD_REQUEST', 'id is required', { status: 400 });

  const removed = await deleteAlertRule(session, data.user.id, id);
  if (!removed.deleted) {
    const status = removed.error === 'Alert rule was not found' ? 404 : 500;
    return err('ALERTS', removed.error || 'Alert rule could not be deleted', { status });
  }
  return ok({ deleted: true, id });
}

const handlers = withDeskEvents('desk.alerts', {
  GET: deskGet,
  POST: deskPost,
  PATCH: deskPatch,
  DELETE: deskDelete,
});
export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
