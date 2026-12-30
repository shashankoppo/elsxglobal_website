export const dynamic = 'force-dynamic';

import { GET as kvGet, POST as kvPost, DELETE as kvDelete } from '@/lib/cloud/http/kv';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

const handlers = withDeskEvents('desk.kv', {
  GET: kvGet,
  POST: kvPost,
  DELETE: kvDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
