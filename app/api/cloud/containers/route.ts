export const dynamic = 'force-dynamic';

import {
  GET as containersGet,
  POST as containersPost,
  PUT as containersPut,
  DELETE as containersDelete,
} from '@/lib/cloud/http/containers';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

const handlers = withDeskEvents('desk.containers', {
  GET: containersGet,
  POST: containersPost,
  PUT: containersPut,
  DELETE: containersDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const PUT = handlers.PUT;
export const DELETE = handlers.DELETE;
