export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { withDeskEvents } from '@/lib/bus/wrapDesk';
import {
  createPipeline,
  loadPipelineDesk,
  removePipeline,
  runPipeline,
  savePipelineSettings,
} from '@/lib/pipelines/server';

async function pipelinesGet(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const id = String(new URL(req.url).searchParams.get('id') || '') || undefined;
  const { desk, error } = await loadPipelineDesk(auth.supabase, auth.userId, id);
  if (error) return err('UNAVAILABLE', error, { status: 503 });
  return ok(desk);
}

async function pipelinesPost(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
  const action = String(body.action || 'create').toLowerCase();

  if (action === 'create') {
    const created = await createPipeline(auth.supabase, auth.userId, {
      name: String(body.name || ''),
      sourceType: body.sourceType,
      source: body.source,
      sinkType: body.sinkType,
      sink: body.sink,
    });
    if ('error' in created) {
      return err(created.status === 409 ? 'CONFLICT' : 'BAD_REQUEST', created.error, { status: created.status });
    }
    return ok({ resource: created.resource });
  }

  if (action === 'settings') {
    const saved = await savePipelineSettings(auth.supabase, auth.userId, {
      id: String(body.id || ''),
      sourceType: body.sourceType,
      source: body.source,
      sinkType: body.sinkType,
      sink: body.sink,
    });
    if ('error' in saved) return err('BAD_REQUEST', saved.error, { status: saved.status });
    return ok({ resource: saved.resource });
  }

  if (action === 'run') {
    const result = await runPipeline(auth.supabase, auth.userId, String(body.id || ''));
    if ('error' in result) {
      return err(result.status === 404 ? 'NOT_FOUND' : result.status === 403 ? 'FORBIDDEN' : 'BAD_REQUEST', result.error, {
        status: result.status,
        details: { copied: result.copied ?? 0, detail: result.detail || result.error },
      });
    }
    return ok({ copied: result.copied, bytes: result.bytes, detail: result.detail, resource: result.resource });
  }

  return err('BAD_REQUEST', 'Unknown pipeline action.', { status: 400 });
}

async function pipelinesDelete(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const id = String(new URL(req.url).searchParams.get('id') || '');
  const result = await removePipeline(auth.supabase, auth.userId, id);
  if ('error' in result) return err('BAD_REQUEST', result.error, { status: result.status });
  return ok({ deleted: true });
}

const handlers = withDeskEvents('desk.pipelines', {
  GET: pipelinesGet,
  POST: pipelinesPost,
  DELETE: pipelinesDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
