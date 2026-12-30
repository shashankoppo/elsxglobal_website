export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import { GET as workersGet, POST as workersPost, DELETE as workersDelete } from '@/lib/cloud/http/workers';
import { withDeskEvents } from '@/lib/bus/wrapDesk';
import {
  BINDING_ACTIONS,
  handleWorkersBindingsDelete,
  handleWorkersBindingsGet,
  handleWorkersBindingsPost,
} from '@/lib/workers/deskBindings';

function wantsBindingQuery(req: NextRequest) {
  const params = new URL(req.url).searchParams;
  return params.get('bindings') === '1' || params.get('triggers') === '1' || params.get('attachable') === '1';
}

async function workersDeskGet(req: NextRequest) {
  if (wantsBindingQuery(req)) return handleWorkersBindingsGet(req);
  return workersGet(req);
}

async function workersDeskPost(req: NextRequest) {
  const body = (await req.clone().json().catch(() => null)) as { action?: unknown } | null;
  const action = body && typeof body === 'object' ? String(body.action || '') : '';
  if (BINDING_ACTIONS.has(action)) return handleWorkersBindingsPost(req);
  return workersPost(req);
}

async function workersDeskDelete(req: NextRequest) {
  const params = new URL(req.url).searchParams;
  if (params.get('binding') || params.get('trigger')) return handleWorkersBindingsDelete(req);
  return workersDelete(req);
}

const handlers = withDeskEvents('desk.workers', {
  GET: workersDeskGet,
  POST: workersDeskPost,
  DELETE: workersDeskDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
