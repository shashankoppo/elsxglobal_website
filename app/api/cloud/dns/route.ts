export const dynamic = 'force-dynamic';

import { GET as dnsGet, POST as dnsPost, DELETE as dnsDelete } from '@/lib/cloud/http/dns';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

const handlers = withDeskEvents('desk.dns', {
  GET: dnsGet,
  POST: dnsPost,
  DELETE: dnsDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
