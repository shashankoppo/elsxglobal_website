import type { SupabaseClient } from '@supabase/supabase-js'
import { notifyUser } from '@/lib/notifications/notify'

export type PublishOfferInput = {
  title: string
  body: string
  href?: string | null
  audience?: 'all_customers'
  endsAt?: string | null
  createdBy?: string | null
  /** Cap deliveries per publish call (safety). */
  limit?: number
}

export type PublishOfferResult = {
  offerId: string
  delivered: number
  skipped: number
  failed: number
}

/**
 * Create an offer and fan out in-app (+ email) notifications to active customers.
 */
export async function publishPlatformOffer(
  admin: SupabaseClient,
  input: PublishOfferInput
): Promise<PublishOfferResult> {
  const title = input.title.trim()
  const body = input.body.trim()
  if (title.length < 4 || body.length < 8) {
    throw new Error('Offer title and body are required')
  }

  const { data: offer, error } = await admin
    .from('platform_offers')
    .insert({
      title,
      body,
      href: input.href || '/vaulthost/pricing',
      audience: input.audience || 'all_customers',
      active: true,
      ends_at: input.endsAt || null,
      created_by: input.createdBy || null,
    })
    .select('id')
    .single()

  if (error || !offer?.id) {
    throw new Error(error?.message || 'Failed to create offer')
  }

  const limit = Math.min(Math.max(input.limit || 200, 1), 1000)
  const { data: services } = await admin
    .from('hosting_services')
    .select('user_id')
    .eq('status', 'active')
    .limit(limit * 3)

  const userIds = Array.from(
    new Set((services || []).map((s) => String(s.user_id)).filter(Boolean))
  ).slice(0, limit)

  let delivered = 0
  let skipped = 0
  let failed = 0

  for (const userId of userIds) {
    const { data: prior } = await admin
      .from('offer_deliveries')
      .select('id')
      .eq('offer_id', offer.id)
      .eq('user_id', userId)
      .maybeSingle()
    if (prior) {
      skipped += 1
      continue
    }

    const notify = await notifyUser({
      userId,
      type: 'offer',
      title,
      message: body,
      severity: 'info',
      href: input.href || '/vaulthost/pricing',
      relatedType: 'offer',
      relatedId: String(offer.id),
      email: {
        event: 'offer_notice',
        offerTitle: title,
      },
    })

    if (!notify.notificationId) {
      if (notify.skipped) skipped += 1
      else failed += 1
      continue
    }

    const { error: delErr } = await admin.from('offer_deliveries').insert({
      offer_id: offer.id,
      user_id: userId,
      notification_id: notify.notificationId,
    })
    if (delErr) failed += 1
    else delivered += 1
  }

  return { offerId: String(offer.id), delivered, skipped, failed }
}
