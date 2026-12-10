export { MAIL_EVENTS, type MailEventId, type MailEventPayload } from '@/lib/mail/events'
export { emitMailEvent, staffOpsInbox } from '@/lib/mail/send'
export { mailTransportConfigured } from '@/lib/mail/transport'
export { renderMail } from '@/lib/mail/templates'
