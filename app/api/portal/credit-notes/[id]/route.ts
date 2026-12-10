export const dynamic = 'force-dynamic'

import { requireAuth } from '@/lib/supabase/auth-helpers'
import { err } from '@/lib/core/api-response'
import { CONTACT } from '@/lib/contact'

/** Printable credit-note statement (HTML → browser Print as PDF). */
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

  const amount = Number(data.amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const reason = String(data.reason || '').replace(/</g, '&lt;')

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Credit note ${id}</title>
<style>
  :root { color-scheme: light; }
  body{font-family:"Segoe UI",system-ui,Arial,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;color:#111;background:#fff}
  header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:16px;margin-bottom:20px}
  h1{font-size:22px;margin:0}
  .brand{font-size:13px;color:#444;line-height:1.45}
  table{width:100%;border-collapse:collapse;margin-top:8px}
  td{padding:10px 8px;border-bottom:1px solid #e5e7eb;font-size:13px;vertical-align:top}
  td:first-child{width:38%;color:#555;font-weight:600}
  .amount{font-size:28px;font-weight:700;margin:8px 0 20px}
  .muted{color:#666;font-size:12px;line-height:1.5}
  .actions{margin:24px 0}
  button{appearance:none;border:1px solid #111;background:#111;color:#fff;padding:10px 16px;font-size:13px;cursor:pointer;border-radius:6px}
  @media print { .actions{display:none} body{margin:0} }
</style></head>
<body>
  <header>
    <div>
      <h1>Credit note</h1>
      <p class="brand">${CONTACT.company.legal}<br/>${CONTACT.company.brand}<br/>${CONTACT.email}</p>
    </div>
    <div class="brand" style="text-align:right">
      Issued ${data.created_at || '—'}<br/>
      Ref ${data.id}
    </div>
  </header>
  <p class="amount">₹${amount}</p>
  <table>
    <tr><td>Order</td><td>${data.order_id || '—'}</td></tr>
    <tr><td>Invoice</td><td>${data.invoice_id || '—'}</td></tr>
    <tr><td>Reason</td><td>${reason}</td></tr>
    <tr><td>Refund reference</td><td>${data.refund_reference || '—'}</td></tr>
  </table>
  <div class="actions"><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
  <p class="muted">This credit note records an exceptional adjustment against your VaultHost account. It does not by itself move money. For GST questions contact ${CONTACT.email}.</p>
</body></html>`

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Content-Disposition': `inline; filename="credit-note-${id.slice(0, 8)}.html"`,
    },
  })
}
