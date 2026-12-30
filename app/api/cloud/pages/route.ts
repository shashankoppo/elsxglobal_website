export const dynamic = 'force-dynamic';

import { GET as pagesGet, POST as pagesPost, PUT as pagesPut, DELETE as pagesDelete } from '@/lib/cloud/http/pages';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

const handlers = withDeskEvents('desk.pages', {
  GET: pagesGet,
  POST: pagesPost,
  PUT: pagesPut,
  DELETE: pagesDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const PUT = handlers.PUT;
export const DELETE = handlers.DELETE;
