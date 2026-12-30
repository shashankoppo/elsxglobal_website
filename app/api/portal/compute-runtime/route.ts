export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { err, ok } from '@/lib/core/api-response';
import { asRecord, asText } from '@/lib/catalog/names';
import {
  checkDurableObjectAlarms,
  computeCapabilities,
  deleteDurableObjectValue,
  getDurableObjectValue,
  listDurableObjectState,
  putDurableObjectValue,
  readWorkflowLastRun,
  runWorkflow,
  type RuntimeFail,
} from '@/lib/compute/runtime';

async function requireUser() {
  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { ok: false as const, response: err('UNAUTHORIZED', 'Sign in to use this desk.', { status: 401 }) };
  }
  return { ok: true as const, supabase, userId: data.user.id };
}

function fail(result: RuntimeFail) {
  const code = result.status === 404 ? 'NOT_FOUND' : result.status === 403 ? 'FORBIDDEN' : result.status === 503 ? 'UNAVAILABLE' : 'BAD_REQUEST';
  return err(code, result.error, { status: result.status });
}

export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const url = new URL(req.url);
  const kind = asText(url.searchParams.get('kind'), 40);
  const id = asText(url.searchParams.get('id'), 40);
  if (!kind) return ok({ capabilities: computeCapabilities() });
  if (kind === 'durable-objects') {
    if (!id) return err('BAD_REQUEST', 'Record id is required.', { status: 400 });
    const listed = await listDurableObjectState(auth.supabase, auth.userId, id);
    if ('error' in listed) return fail(listed);
    return ok({ resource: listed.resource, entries: listed.entries });
  }
  if (kind === 'workflows') {
    if (!id) return err('BAD_REQUEST', 'Record id is required.', { status: 400 });
    const last = await readWorkflowLastRun(auth.supabase, auth.userId, id);
    if ('error' in last) return fail(last);
    return ok({ resource: last.resource, last: last.last });
  }
  return err('BAD_REQUEST', 'Unknown compute runtime.', { status: 400 });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
  const input = body as Record<string, unknown>;
  const action = asText(input.action, 40).toLowerCase();
  const id = asText(input.id, 40);
  const payload = asRecord(input.payload);
  if (!action) return err('BAD_REQUEST', 'An action is required.', { status: 400 });
  if (!id && action !== 'capabilities') return err('BAD_REQUEST', 'Record id is required.', { status: 400 });

  if (action === 'capabilities') return ok({ capabilities: computeCapabilities() });

  if (action === 'do.get') {
    const got = await getDurableObjectValue(auth.supabase, auth.userId, id, payload.key);
    if ('error' in got) return fail(got);
    return ok({ key: got.key, value: got.value, resource: got.resource });
  }
  if (action === 'do.put') {
    const put = await putDurableObjectValue(auth.supabase, auth.userId, id, payload.key, payload.value);
    if ('error' in put) return fail(put);
    return ok({ key: put.key, value: put.value, resource: put.resource });
  }
  if (action === 'do.delete') {
    const removed = await deleteDurableObjectValue(auth.supabase, auth.userId, id, payload.key);
    if ('error' in removed) return fail(removed);
    return ok({ key: removed.key, deleted: true, resource: removed.resource });
  }
  if (action === 'do.list') {
    const listed = await listDurableObjectState(auth.supabase, auth.userId, id);
    if ('error' in listed) return fail(listed);
    return ok({ resource: listed.resource, entries: listed.entries });
  }
  if (action === 'do.alarm') {
    const checked = await checkDurableObjectAlarms(auth.supabase, auth.userId, id);
    if ('error' in checked) return fail(checked);
    return ok({
      resource: checked.resource,
      alarmAt: checked.alarmAt,
      due: checked.due,
      reason: checked.reason,
    });
  }
  if (action === 'wf.run') {
    const ran = await runWorkflow(auth.supabase, auth.userId, id);
    if ('error' in ran) return fail(ran);
    return ok({ resource: ran.resource, status: ran.status, steps: ran.steps, output: ran.output });
  }
  if (action === 'wf.last') {
    const last = await readWorkflowLastRun(auth.supabase, auth.userId, id);
    if ('error' in last) return fail(last);
    return ok({ resource: last.resource, last: last.last });
  }
  if (action === 'browser.run' || action === 'sandbox.run' || action === 'sandbox.launch') {
    return err('UNAVAILABLE', 'This runtime is not available on this deployment.', { status: 503 });
  }
  return err('BAD_REQUEST', 'Unknown compute action.', { status: 400 });
}
