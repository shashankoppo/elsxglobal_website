export const dynamic = 'force-dynamic'

import { requireAuth } from '@/lib/supabase/auth-helpers'
import { err } from '@/lib/core/api-response'
import { CONTACT } from '@/lib/contact'

/** Simple printable credit-note statement (HTML). */
export async function GET(
  _request: Request,
  context: { params: { id: string } }
) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  const id = context.params.id
  const { data, error } = await auth.supabase
    .from('credit_notes')
    .select('*')
    .eq('id', id)
    .eq('user_id', auth.userId)
    .maybeSingle()

  if (error || !data) {
    return err('NOT_FOUND', 'Credit note not found', { status: 404 })
  }

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>Credit note ${id}</title>
<style>body{font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:40px auto;color:#111}
h1{font-size:20px}table{width:100%;border-collapse:collapse;margin-top:16px}
td{padding:8px;border-bottom:1px solid #ddd;font-size:13px}
.muted{color:#666;font-size:12px}</style></head>
<body>
  <h1>Credit note</h1>
  <p class="muted">${CONTACT.company.legal} · ${CONTACT.company.brand}</p>
  <table>
    <tr><td>Credit note id</td><td>${data.id}</td></tr>
    <tr><td>Order</td><td>${data.order_id || '—'}</td></tr>
    <tr><td>Invoice</td><td>${data.invoice_id || '—'}</td></tr>
    <tr><td>Amount (INR)</td><td>${Number(data.amount || 0).toFixed(2)}</td></tr>
    <tr><td>Reason</td><td>${String(data.reason || '').replace(/</g, '&lt;')}</td></tr>
    <tr><td>Refund reference</td><td>${data.refund_reference || '—'}</td></tr>
    <tr><td>Issued</td><td>${data.created_at || '—'}</td></tr>
  </table>
  <p class="muted">This credit note records an exceptional adjustment. It does not by itself move money.</p>
</body></html>`

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
    },
  })
}
