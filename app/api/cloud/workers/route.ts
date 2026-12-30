export const dynamic = 'force-dynamic';

import { GET as workersGet, POST as workersPost, DELETE as workersDelete } from '@/lib/cloud/http/workers';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

const handlers = withDeskEvents('desk.workers', {
  GET: workersGet,
  POST: workersPost,
  DELETE: workersDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
