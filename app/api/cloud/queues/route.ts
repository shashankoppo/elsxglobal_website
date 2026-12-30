export const dynamic = 'force-dynamic';

import { GET as queuesGet, POST as queuesPost, DELETE as queuesDelete } from '@/lib/cloud/http/queues';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

const handlers = withDeskEvents('desk.queues', {
  GET: queuesGet,
  POST: queuesPost,
  DELETE: queuesDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
