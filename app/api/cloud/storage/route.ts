export const dynamic = 'force-dynamic';

import { GET as storageGet, POST as storagePost, DELETE as storageDelete } from '@/lib/cloud/http/storage';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

const handlers = withDeskEvents('desk.object-storage', {
  GET: storageGet,
  POST: storagePost,
  DELETE: storageDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
