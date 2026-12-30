/**
 * Transactional email event catalog.
 * Auth OTP / recovery / magic-link are owned by GoTrue (SMTP on the auth service).
 * Everything below is sent by the Next.js app via lib/mail/send.ts.
 */

export const MAIL_EVENTS = {
  order_placed: {
    id: 'order_placed',
    trigger: 'Checkout creates a pending hosting_orders row',
    audience: 'customer',
    required: ['to', 'orderId', 'planName'] as const,
  },
  payment_received: {
    id: 'payment_received',
    trigger: 'Atomic claim succeeds in fulfillOrder (verify or Razorpay webhook)',
    audience: 'customer',
    required: ['to', 'planName'] as const,
  },
  awaiting_credentials: {
    id: 'awaiting_credentials',
    trigger: 'Manual fulfillment mode after payment — service is pending_provisioning',
    audience: 'customer',
    required: ['to', 'orderId', 'planName'] as const,
  },
  credentials_delivered: {
    id: 'credentials_delivered',
    trigger: 'Provisioning finished — automatic adapter or staff delivery, with or without a static IP',
    audience: 'customer',
    required: ['to', 'serviceId', 'planName'] as const,
  },
  invoice_issued: {
    id: 'invoice_issued',
    trigger: 'hosting_invoices row created during fulfillment',
    audience: 'customer',
    required: ['to', 'invoiceId'] as const,
  },
  ticket_created: {
    id: 'ticket_created',
    trigger: 'Customer opens a support ticket',
    audience: 'customer',
    required: ['to', 'ticketId', 'subject'] as const,
  },
  ticket_replied: {
    id: 'ticket_replied',
    trigger: 'Admin reply-ticket',
    audience: 'customer',
    required: ['to', 'ticketId', 'subject'] as const,
  },
  contact_lead: {
    id: 'contact_lead',
    trigger: 'Marketing contact form submitted',
    audience: 'staff',
    required: ['to', 'name', 'email', 'message'] as const,
  },
  admin_payment_alert: {
    id: 'admin_payment_alert',
    trigger: 'Payment claimed — notify ops that activation may be needed',
    audience: 'staff',
    required: ['to', 'orderId', 'planName'] as const,
  },
  renewal_reminder: {
    id: 'renewal_reminder',
    trigger: 'Daily collector — service renews in 7 / 3 / 1 days',
    audience: 'customer',
    required: ['to', 'serviceId', 'planName'] as const,
  },
  offer_notice: {
    id: 'offer_notice',
    trigger: 'Admin publishes a platform offer to customers',
    audience: 'customer',
    required: ['to', 'subject'] as const,
  },
  org_invite: {
    id: 'org_invite',
    trigger: 'Organization owner invites a teammate with an existing portal account',
    audience: 'customer',
    required: ['to', 'subject'] as const,
  },
  reseller_invite: {
    id: 'reseller_invite',
    trigger: 'Reseller invites a customer email to accept a portal link',
    audience: 'customer',
    required: ['to', 'subject', 'href'] as const,
  },
  deal_room_invite: {
    id: 'deal_room_invite',
    trigger: 'Deal room owner invites a participant by email',
    audience: 'customer',
    required: ['to', 'subject', 'href'] as const,
  },
  ticket_csat: {
    id: 'ticket_csat',
    trigger: 'Support ticket resolved — ask for CSAT',
    audience: 'customer',
    required: ['to', 'ticketId', 'subject'] as const,
  },
  onion_request_update: {
    id: 'onion_request_update',
    trigger: 'Staff records or replaces an onion hostname, or marks the request failed/disabled',
    audience: 'customer',
    required: ['to', 'serviceId', 'subject'] as const,
  },
  staff_notice: {
    id: 'staff_notice',
    trigger: 'Staff compose desk sends an operational message',
    audience: 'customer',
    required: ['to', 'subject', 'message'] as const,
  },
  quote_sent: {
    id: 'quote_sent',
    trigger: 'Staff sends a sales quote to the customer',
    audience: 'customer',
    required: ['to', 'subject', 'href'] as const,
  },
  account_onboarded: {
    id: 'account_onboarded',
    trigger: 'Master admin creates a customer account from the onboarding desk',
    audience: 'customer',
    required: ['to', 'name'] as const,
  },
  payment_failed: {
    id: 'payment_failed',
    trigger: 'Razorpay payment.failed or customer payment attempt failed',
    audience: 'customer',
    required: ['to', 'orderId', 'planName'] as const,
  },
  refund_issued: {
    id: 'refund_issued',
    trigger: 'Staff refunds an order and writes a credit note',
    audience: 'customer',
    required: ['to', 'orderId'] as const,
  },
  service_suspended: {
    id: 'service_suspended',
    trigger: 'Staff, expiry, or dunning suspends a service',
    audience: 'customer',
    required: ['to', 'serviceId'] as const,
  },
  service_restored: {
    id: 'service_restored',
    trigger: 'A paid renewal or staff restore returns a suspended service to active',
    audience: 'customer',
    required: ['to', 'serviceId'] as const,
  },
  wallet_topup: {
    id: 'wallet_topup',
    trigger: 'Wallet top-up captured and credited',
    audience: 'customer',
    required: ['to'] as const,
  },
  payment_proof_received: {
    id: 'payment_proof_received',
    trigger: 'Customer uploads UPI or bank proof for verification',
    audience: 'customer',
    required: ['to', 'orderId'] as const,
  },
  domain_registered: {
    id: 'domain_registered',
    trigger: 'Paid domain registration succeeds at the registrar',
    audience: 'customer',
    required: ['to', 'serviceId'] as const,
  },
  ticket_customer_replied: {
    id: 'ticket_customer_replied',
    trigger: 'Customer replies on a support ticket',
    audience: 'staff',
    required: ['to', 'ticketId', 'subject'] as const,
  },
} as const

export type MailEventId = keyof typeof MAIL_EVENTS

export type MailEventPayload = {
  to: string
  orderId?: string
  invoiceId?: string
  serviceId?: string
  ticketId?: string
  planName?: string
  subject?: string
  name?: string
  email?: string
  company?: string
  serviceInterest?: string
  message?: string
  hostname?: string
  ipAddress?: string | null
  username?: string | null
  sshPort?: number | null
  webConsoleUrl?: string | null
  controlPanelUrl?: string | null
  guacamoleUrl?: string | null
  manualOnly?: boolean
  replyPreview?: string
  href?: string
  daysLeft?: number
  quoteNumber?: string
  totalInr?: string
}
