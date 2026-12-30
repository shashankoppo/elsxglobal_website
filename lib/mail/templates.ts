import { CONTACT } from '@/lib/contact'
import type { MailEventId, MailEventPayload } from '@/lib/mail/events'

function siteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '') ||
    CONTACT.website.main
  )
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function layout(title: string, bodyHtml: string): string {
  const brand = CONTACT.company.brand
  const support = CONTACT.email.support
  const phone = CONTACT.phone.primary
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#0b1220;color:#e8eefc;font-family:Segoe UI,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b1220;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;background:#121a2b;border:1px solid #243047;border-radius:16px;overflow:hidden;">
        <tr><td style="padding:24px 28px;border-bottom:1px solid #243047;">
          <div style="font-size:18px;font-weight:700;letter-spacing:-0.02em;">${escapeHtml(brand)}</div>
          <div style="font-size:12px;color:#9fb0cc;margin-top:4px;">${escapeHtml(CONTACT.company.platform)} · ${escapeHtml(CONTACT.company.legal)}</div>
        </td></tr>
        <tr><td style="padding:28px;">${bodyHtml}</td></tr>
        <tr><td style="padding:18px 28px;border-top:1px solid #243047;font-size:12px;color:#9fb0cc;line-height:1.5;">
          Support: <a href="mailto:${escapeHtml(support)}" style="color:#7db4ff;">${escapeHtml(support)}</a>
          · ${escapeHtml(phone)}
          · <a href="${escapeHtml(CONTACT.whatsapp.url)}" style="color:#7db4ff;">WhatsApp</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

function cta(href: string, label: string): string {
  return `<p style="margin:24px 0 0;"><a href="${escapeHtml(href)}" style="display:inline-block;background:#3b82f6;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:600;font-size:14px;">${escapeHtml(label)}</a></p>`
}

function row(label: string, value?: string | null): string {
  if (!value) return ''
  return `<tr><td style="padding:6px 0;color:#9fb0cc;font-size:13px;width:140px;">${escapeHtml(label)}</td><td style="padding:6px 0;font-size:13px;color:#e8eefc;">${escapeHtml(value)}</td></tr>`
}

export function renderMail(
  event: MailEventId,
  payload: MailEventPayload
): { subject: string; html: string; text: string } {
  const portal = `${siteUrl()}/portal`
  const services = `${siteUrl()}/portal/service`
  const support = `${siteUrl()}/portal/support`
  const plan = payload.planName || 'VaultHost plan'

  switch (event) {
    case 'order_placed': {
      const subject = `Order received — ${plan}`
      const text = `We received your order ${payload.orderId || ''}. Complete payment if it is still pending, then watch ${portal} for activation.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Order received</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">Thanks for choosing ${escapeHtml(CONTACT.company.platform)}. Your order is recorded and waiting for payment confirmation.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">${row('Order', payload.orderId)}${row('Plan', plan)}</table>
         ${cta(portal, 'Open client portal')}`
      )
      return { subject, html, text }
    }
    case 'payment_received': {
      const subject = `Payment confirmed — ${plan}`
      const text = `Payment for order ${payload.orderId || ''} is confirmed. Open ${services} for status.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Payment confirmed</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">We verified payment for your order. Activation continues next — either automatic provisioning or staff credential delivery.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">${row('Order', payload.orderId)}${row('Plan', plan)}</table>
         ${cta(services, 'View services')}`
      )
      return { subject, html, text }
    }
    case 'awaiting_credentials': {
      const subject = `Your ${plan} is being prepared`
      const text = `Payment is in. Staff are preparing access for order ${payload.orderId || ''}. You will get another email when SSH/console details are ready.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Preparing your service</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">Payment succeeded. Your service is in <strong>awaiting credentials</strong> while engineering finishes setup. This is normal for manual fulfillment. You will receive a second email with SSH and console access.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">${row('Order', payload.orderId)}${row('Plan', plan)}</table>
         ${cta(services, 'Track activation')}`
      )
      return { subject, html, text }
    }
    case 'credentials_delivered': {
      const rawConsole = String(payload.guacamoleUrl || payload.webConsoleUrl || '').trim()
      const consoleUrl = /\/#\/client\/|[?&](connection|id)=/i.test(rawConsole) ? rawConsole : ''
      const subject = `Provisioning complete — ${plan}`
      const addressLine = payload.ipAddress
        ? `Static IPv4: ${payload.ipAddress}`
        : 'Static IPv4: not included (optional add-on).'
      const text = [
        `Provisioning is complete for ${plan}.`,
        payload.hostname ? `Hostname: ${payload.hostname}` : '',
        addressLine,
        payload.username ? `SSH user: ${payload.username}` : '',
        consoleUrl ? `Guacamole: ${consoleUrl}` : 'Browser console: open the service in the portal after staff bind a session.',
        `Portal: ${services}/${payload.serviceId || ''}`,
      ]
        .filter(Boolean)
        .join('\n')
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Provisioning is complete</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">Your server is ready. This mail is sent when setup finishes automatically and when staff save the server by hand. A browser console appears only after a session is bound to this server. A static IPv4 is listed only when that add-on is on the server.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">
           ${row('Service', payload.serviceId)}
           ${row('Plan', plan)}
           ${row('Hostname', payload.hostname)}
           ${row('Static IPv4', payload.ipAddress || 'Not included')}
           ${row('SSH user', payload.username)}
           ${row('SSH port', payload.sshPort ? String(payload.sshPort) : null)}
           ${row('Guacamole', consoleUrl || 'Not bound yet')}
         </table>
         ${consoleUrl ? cta(consoleUrl, 'Open Guacamole') : ''}
         ${cta(`${services}/${payload.serviceId || ''}`, 'Open service in portal')}`
      )
      return { subject, html, text }
    }
    case 'invoice_issued': {
      const subject = `Invoice ready — order ${payload.orderId || ''}`
      const text = `Invoice ${payload.invoiceId || ''} is available in ${siteUrl()}/portal/invoice`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Invoice issued</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">Your tax invoice is available in the portal. Keep it for GST records.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">${row('Order', payload.orderId)}${row('Invoice', payload.invoiceId)}${row('Plan', plan)}</table>
         ${cta(`${siteUrl()}/portal/invoice`, 'View invoices')}`
      )
      return { subject, html, text }
    }
    case 'ticket_created': {
      const subject = `Support ticket received — ${payload.subject || payload.ticketId || 'ticket'}`
      const text = `We received ticket ${payload.ticketId || ''}. Track it at ${support}.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Ticket received</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">Our team will reply in the portal. You will get another email when there is a staff response.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">${row('Ticket', payload.ticketId)}${row('Subject', payload.subject)}</table>
         ${cta(`${support}/${payload.ticketId || ''}`, 'Open ticket')}`
      )
      return { subject, html, text }
    }
    case 'ticket_replied': {
      const subject = `Support update — ${payload.subject || payload.ticketId || 'ticket'}`
      const text = `There is a new reply on ticket ${payload.ticketId || ''}. ${payload.replyPreview || ''} ${support}`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">New support reply</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">Staff replied to your ticket. Sign in to continue the thread.</p>
         ${payload.replyPreview ? `<blockquote style="margin:16px 0;padding:12px 14px;border-left:3px solid #3b82f6;background:#0b1220;color:#c5d2e8;font-size:13px;">${escapeHtml(payload.replyPreview)}</blockquote>` : ''}
         <table role="presentation" style="margin-top:8px;width:100%;">${row('Ticket', payload.ticketId)}${row('Subject', payload.subject)}</table>
         ${cta(`${support}/${payload.ticketId || ''}`, 'Continue in portal')}`
      )
      return { subject, html, text }
    }
    case 'contact_lead': {
      const subject = `New website lead — ${payload.name || 'visitor'}`
      const text = `Lead from ${payload.name} <${payload.email}> / ${payload.company || ''} / ${payload.serviceInterest || ''}\n\n${payload.message || ''}`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">New contact lead</h1>
         <table role="presentation" style="margin-top:8px;width:100%;">
           ${row('Name', payload.name)}
           ${row('Email', payload.email)}
           ${row('Company', payload.company)}
           ${row('Interest', payload.serviceInterest)}
         </table>
         <p style="margin:16px 0 0;color:#c5d2e8;white-space:pre-wrap;font-size:13px;line-height:1.55;">${escapeHtml(payload.message || '')}</p>`
      )
      return { subject, html, text }
    }
    case 'admin_payment_alert': {
      const subject = `[Ops] Payment claimed — ${plan}`
      const text = `Order ${payload.orderId || ''} paid. Manual activation may be required. ${siteUrl()}/admin`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Payment claimed</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">Deliver credentials if the service is still awaiting setup.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">${row('Order', payload.orderId)}${row('Plan', plan)}${row('Customer', payload.email || payload.to)}</table>
         ${cta(`${siteUrl()}/admin`, 'Open admin')}`
      )
      return { subject, html, text }
    }
    case 'renewal_reminder': {
      const days = payload.daysLeft ?? 7
      const subject = `Renewal in ${days} day${days === 1 ? '' : 's'} — ${plan}`
      const text = `Your ${plan} renews in ${days} day(s). Service ${payload.serviceId || ''}. Open ${services} to review billing.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Renewal reminder</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">Your service is due for renewal soon. Review billing in the portal so access is not interrupted.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">
           ${row('Plan', plan)}
           ${row('Service', payload.serviceId)}
           ${row('Days left', String(days))}
         </table>
         ${cta(payload.href || `${siteUrl()}/portal/billing`, 'Review billing')}`
      )
      return { subject, html, text }
    }
    case 'offer_notice': {
      const subject = payload.subject || 'An offer from ELSxGlobal'
      const text = `${subject}\n\n${payload.message || ''}\n${payload.href || portal}`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">${escapeHtml(subject)}</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;white-space:pre-wrap;">${escapeHtml(payload.message || '')}</p>
         ${cta(payload.href || `${siteUrl()}/vaulthost/pricing`, 'View offer')}`
      )
      return { subject, html, text }
    }
    case 'deal_room_invite': {
      const subject = payload.subject || 'You were invited to a deal room'
      const href = payload.href || `${siteUrl()}/portal/deal-room/`
      const text = `${subject}\n\n${payload.message || 'Sign in to the portal to accept the invite and open the room.'}\n${href}`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Deal room invite</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;white-space:pre-wrap;">${escapeHtml(payload.message || 'Sign in to accept the invite and open the room.')}</p>
         ${cta(href, 'Open deal room')}`
      )
      return { subject, html, text }
    }
    case 'org_invite': {
      const subject = payload.subject || 'Organization invite'
      const text = `${subject}\n\n${payload.message || ''}\n${payload.href || `${siteUrl()}/portal/organization`}`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Organization invite</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;white-space:pre-wrap;">${escapeHtml(payload.message || 'You were added to an agency organization.')}</p>
         ${cta(payload.href || `${siteUrl()}/portal/organization`, 'Open organization')}`
      )
      return { subject, html, text }
    }
    case 'reseller_invite': {
      const subject = payload.subject || 'You were invited to a VaultHost reseller'
      const href = payload.href || `${siteUrl()}/portal/reseller-invite/`
      const text = `${subject}\n\n${payload.message || 'Sign in with the invited email and accept the invite.'}\n${href}`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Reseller customer invite</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;white-space:pre-wrap;">${escapeHtml(payload.message || 'Sign in with the invited email and accept the invite. Checkout stays on VaultHost.')}</p>
         ${cta(href, 'Accept invite')}`
      )
      return { subject, html, text }
    }
    case 'onion_request_update': {
      const desk = payload.href
        ? `${siteUrl()}${payload.href.startsWith('/') ? payload.href : `/${payload.href}`}`
        : `${siteUrl()}/portal/cloud/onion/`
      const subject = payload.subject || 'Onion hosting update'
      const hostname = payload.hostname || ''
      const text = [
        payload.message || subject,
        hostname ? `Recorded hostname: ${hostname}` : '',
        `Open ${desk}`,
      ]
        .filter(Boolean)
        .join('\n')
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">${escapeHtml(subject)}</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">${escapeHtml(payload.message || 'Your onion hosting request was updated.')}</p>
         <table role="presentation" style="margin-top:18px;width:100%;">
           ${row('Request', payload.planName || payload.serviceId)}
           ${row('Recorded hostname', hostname || null)}
         </table>
         ${cta(desk, 'Open onion hosting')}`
      )
      return { subject, html, text }
    }
    case 'staff_notice': {
      const subject = payload.subject || 'Message from support'
      const text = [payload.message || subject, `Support: ${CONTACT.email.support}`].join('\n\n')
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">${escapeHtml(subject)}</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;white-space:pre-wrap;">${escapeHtml(payload.message || '')}</p>
         ${cta(`${siteUrl()}/portal/support`, 'Open support')}`
      )
      return { subject, html, text }
    }
    case 'ticket_csat': {
      const subject = `How did we do? — ${payload.subject || 'support ticket'}`
      const text = `Your ticket ${payload.ticketId || ''} is resolved. Rate the experience at ${support}/${payload.ticketId || ''}`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Rate your support experience</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">Your ticket is resolved. A quick score helps us keep SLA quality honest.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">${row('Ticket', payload.ticketId)}${row('Subject', payload.subject)}</table>
         ${cta(`${support}/${payload.ticketId || ''}`, 'Submit feedback')}`
      )
      return { subject, html, text }
    }
    case 'quote_sent': {
      const subject = payload.subject || `Quote ${payload.quoteNumber || ''}`.trim() || 'Your VaultHost quote'
      const href = payload.href || `${siteUrl()}/vaulthost/checkout`
      const text = [
        `Your quote ${payload.quoteNumber || ''} is ready.`,
        payload.totalInr ? `Payable total: ${payload.totalInr}` : '',
        payload.message || '',
        `Open checkout: ${href}`,
      ]
        .filter(Boolean)
        .join('\n')
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Sales quote</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">Your quote is ready. Tax follows the buyer country on the quote. Settlement stays INR.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">${row('Quote', payload.quoteNumber)}${row('Total', payload.totalInr)}${row('Plan', payload.planName)}</table>
         ${payload.message ? `<p style="margin:16px 0 0;color:#c5d2e8;white-space:pre-wrap;">${escapeHtml(payload.message)}</p>` : ''}
         ${cta(href, 'Open checkout')}`
      )
      return { subject, html, text }
    }
    case 'account_onboarded': {
      const subject = 'Your ELSxGlobal account is ready'
      const href = payload.href || `${siteUrl()}/portal/reset-password/`
      const text = `Hello ${payload.name || ''},\n\nAn operator created your account. Set a password at ${href}`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Account created</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">An operator created your ${escapeHtml(CONTACT.company.platform)} account. Use the button to set a password if a reset link was issued.</p>
         ${cta(href, 'Set password')}`
      )
      return { subject, html, text }
    }
    case 'payment_failed': {
      const subject = `Payment failed — ${plan}`
      const href = `${siteUrl()}/portal/billing`
      const text = `Payment for order ${payload.orderId || ''} did not complete. Retry from ${href}.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Payment failed</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">The payment for ${escapeHtml(plan)} did not complete. Open billing to retry or choose another method.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">${row('Order', payload.orderId)}${row('Plan', plan)}</table>
         ${cta(href, 'Open billing')}`
      )
      return { subject, html, text }
    }
    case 'refund_issued': {
      const subject = `Refund recorded — ${plan}`
      const href = `${siteUrl()}/portal/credit-notes`
      const text = `A refund was recorded for order ${payload.orderId || ''}. Credit notes are at ${href}.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Refund recorded</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">A refund was recorded for this order. The credit note is on your account.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">${row('Order', payload.orderId)}${row('Plan', plan)}</table>
         ${cta(href, 'Open credit notes')}`
      )
      return { subject, html, text }
    }
    case 'service_suspended': {
      const subject = `Service suspended — ${plan}`
      const href = payload.serviceId ? `${siteUrl()}/portal/service/${payload.serviceId}` : services
      const text = `${plan} is suspended. Open ${href} or billing to restore it after payment.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Service suspended</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">${escapeHtml(plan)} is suspended. Pay any open invoice or contact support to restore it.</p>
         ${cta(href, 'Open service')}`
      )
      return { subject, html, text }
    }
    case 'service_restored': {
      const subject = `Service restored — ${plan}`
      const href = payload.serviceId ? `${siteUrl()}/portal/service/${payload.serviceId}` : services
      const text = `${plan} is active again.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Service restored</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">${escapeHtml(plan)} is active again after payment or staff restore.</p>
         ${cta(href, 'Open service')}`
      )
      return { subject, html, text }
    }
    case 'wallet_topup': {
      const subject = 'Wallet credited'
      const href = `${siteUrl()}/portal/billing`
      const amount = payload.totalInr ? `₹${payload.totalInr}` : 'Your wallet'
      const text = `${amount} was added to your wallet.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Wallet credited</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">${escapeHtml(amount)} was added to your wallet. Open billing to see the balance and any invoices it can pay.</p>
         ${cta(href, 'Open billing')}`
      )
      return { subject, html, text }
    }
    case 'payment_proof_received': {
      const subject = 'Payment proof received'
      const href = `${siteUrl()}/portal/billing`
      const text = `We received payment proof for order ${payload.orderId || ''}. Staff will verify it.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Payment proof received</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">Staff will verify the UPI or bank proof for this order. The order stays pending until that check finishes.</p>
         <table role="presentation" style="margin-top:18px;width:100%;">${row('Order', payload.orderId)}</table>
         ${cta(href, 'Open billing')}`
      )
      return { subject, html, text }
    }
    case 'domain_registered': {
      const subject = `Domain registered — ${payload.hostname || plan}`
      const href = payload.serviceId ? `${siteUrl()}/portal/service/${payload.serviceId}` : `${siteUrl()}/portal/domains`
      const text = `${payload.hostname || 'Your domain'} is registered.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Domain registered</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">${escapeHtml(payload.hostname || 'Your domain')} is registered. Manage nameservers and lock from the domain desk.</p>
         ${cta(href, 'Open domain')}`
      )
      return { subject, html, text }
    }
    case 'ticket_customer_replied': {
      const subject = `Customer reply — ${payload.subject || 'Support ticket'}`
      const href = payload.href || `${siteUrl()}/admin/tickets/`
      const text = `A customer replied on ticket ${payload.ticketId || ''}.`
      const html = layout(
        subject,
        `<h1 style="margin:0 0 12px;font-size:22px;">Customer replied</h1>
         <p style="margin:0;color:#c5d2e8;line-height:1.55;">${escapeHtml(payload.replyPreview || 'A customer posted a reply on a support ticket.')}</p>
         ${cta(href.startsWith('http') ? href : `${siteUrl()}${href.startsWith('/') ? href : `/${href}`}`, 'Open tickets')}`
      )
      return { subject, html, text }
    }
    default: {
      const subject = 'ELSxGlobal notification'
      return { subject, html: layout(subject, '<p>Notification</p>'), text: subject }
    }
  }
}
