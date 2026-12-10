export type NotificationType =
  | 'system'
  | 'billing'
  | 'security'
  | 'support'
  | 'offer'
  | 'renewal'

export type NotificationSeverity = 'info' | 'success' | 'warn' | 'error'

export type NotifyInput = {
  userId: string
  type: NotificationType
  title: string
  message: string
  severity?: NotificationSeverity
  href?: string | null
  relatedType?: string | null
  relatedId?: string | null
  /** Also send transactional email when prefs allow (or force for security). */
  email?: {
    to?: string
    event?: 'renewal_reminder' | 'offer_notice'
    planName?: string
    serviceId?: string
    orderId?: string
    offerTitle?: string
    daysLeft?: number
  }
  forceEmail?: boolean
}
