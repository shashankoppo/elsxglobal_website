export const dynamic = 'force-dynamic';

import { GET as tunnelGet, POST as tunnelPost, DELETE as tunnelDelete } from '@/lib/cloud/http/tunnel';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

const tunnelHandlers = withDeskEvents('desk.tunnels', {
  GET: tunnelGet,
  POST: tunnelPost,
  DELETE: tunnelDelete,
});
const handlers = withDeskEvents('desk.connectors', tunnelHandlers);

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
