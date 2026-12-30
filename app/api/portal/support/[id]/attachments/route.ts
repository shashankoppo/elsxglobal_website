import { requireAuth } from '@/lib/supabase/auth-helpers'
import { ok, err } from '@/lib/core/api-response'
import { isTicketId } from '@/lib/support/tickets'
import { callerMayOperateSupportOwner, listAccessibleOwnerIds } from '@/lib/portal/serviceAccess'
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic'

const ALLOWED = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'text/x-log',
])

async function loadOwnTicket(
  auth: { supabase: { from: (t: string) => any /* PostgREST builder — TODO: generate types */ }; userId: string },
  id: string,
) {
  const ownerIds = await listAccessibleOwnerIds(auth.supabase, auth.userId)
  const { data } = await auth.supabase
    .from('support_tickets')
    .select('id, user_id, status')
    .eq('id', id)
    .in('user_id', ownerIds)
    .maybeSingle()
  return data
}

async function deskPost(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const id = String(params.id || '')
  if (!isTicketId(id)) return err('NOT_FOUND', 'Ticket not found', { status: 404 })
  const ticket = await loadOwnTicket(auth, id)
  if (!ticket) return err('NOT_FOUND', 'Ticket not found', { status: 404 })
  if (!(await callerMayOperateSupportOwner(auth.supabase, auth.userId, String(ticket.user_id || '')))) {
    return err('FORBIDDEN', 'This seat can read the ticket. Attachments need an operator seat.', { status: 403 })
  }
  if (String(ticket.status).toLowerCase() === 'closed') {
    return err('TICKET_CLOSED', 'This ticket is closed. Open a new ticket if you still need help.', { status: 409 })
  }

  const body = (await request.json().catch(() => ({}))) as {
    file_name?: string
    content_type?: string
    content_base64?: string
  }
  const fileName = String(body.file_name || '').trim().slice(0, 120)
  const contentType = String(body.content_type || 'application/octet-stream')
  const raw = String(body.content_base64 || '')
  if (!fileName || !raw) return err('VALIDATION_ERROR', 'File name and bytes are required', { status: 400 })
  if (!ALLOWED.has(contentType)) {
    return err('VALIDATION_ERROR', 'Attach a PDF, PNG, JPEG, or text file', { status: 400 })
  }
  const bytes = Buffer.from(raw, 'base64')
  if (!bytes.length || bytes.length > 2 * 1024 * 1024) {
    return err('VALIDATION_ERROR', 'File must be between 1 byte and 2 MB', { status: 400 })
  }

  const objectKey = `${id}/${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]+/g, '_')}`
  const { putStoredObject } = await import('@/lib/storage/objectStore')
  const stored = await putStoredObject({
    supabase: auth.supabase as never,
    tenantId: String(ticket.user_id || auth.userId),
    bucketName: 'support-attachments',
    objectKey,
    body: bytes,
    contentType,
  })
  if (!stored.ok) return err('UNAVAILABLE', stored.message, { status: 503 })

  const { data, error } = await auth.supabase
    .from('ticket_attachments')
    .insert({
      ticket_id: id,
      user_id: String(ticket.user_id || auth.userId),
      file_name: fileName,
      content_type: contentType,
      byte_size: bytes.length,
      storage_path: objectKey,
    })
    .select('id, file_name, content_type, byte_size, created_at')
    .maybeSingle()
  if (error || !data) return err('SAVE_FAILED', 'Attachment metadata could not be saved', { status: 503 })
  return ok({ attachment: data })
}

async function deskGet(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const id = String(params.id || '')
  const attachmentId = new URL(request.url).searchParams.get('attachment_id') || ''
  if (!isTicketId(id) || !attachmentId) return err('NOT_FOUND', 'Attachment not found', { status: 404 })
  const ticket = await loadOwnTicket(auth, id)
  if (!ticket) return err('NOT_FOUND', 'Ticket not found', { status: 404 })

  const { data: attachment } = await auth.supabase
    .from('ticket_attachments')
    .select('id, file_name, content_type, storage_path, user_id')
    .eq('id', attachmentId)
    .eq('ticket_id', id)
    .maybeSingle()
  if (!attachment) return err('NOT_FOUND', 'Attachment not found', { status: 404 })

  const { getStoredObject } = await import('@/lib/storage/objectStore')
  const stored = await getStoredObject({
    supabase: auth.supabase as never,
    tenantId: String(attachment.user_id || auth.userId),
    bucketName: 'support-attachments',
    objectKey: String(attachment.storage_path),
  })
  if (!stored.ok) return err('UNAVAILABLE', stored.message, { status: 503 })
  return new Response(new Uint8Array(stored.body), {
    headers: {
      'Content-Type': String(attachment.content_type || stored.contentType || 'application/octet-stream'),
      'Content-Disposition': `attachment; filename="${String(attachment.file_name || 'attachment').replace(/"/g, '')}"`,
    },
  })
}

const handlers = withDeskEvents('portal.support', { GET: deskGet, POST: deskPost });
export const GET = handlers.GET;
export const POST = handlers.POST;
