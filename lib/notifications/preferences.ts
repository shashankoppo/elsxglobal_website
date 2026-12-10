import type { SupabaseClient } from '@supabase/supabase-js'

export type NotificationPreferences = {
  user_id: string
  email_enabled: boolean
  sms_enabled: boolean
  push_enabled: boolean
  offers_enabled: boolean
  renewal_reminders_enabled: boolean
  phone_e164?: string | null
}

const DEFAULTS: Omit<NotificationPreferences, 'user_id'> = {
  email_enabled: true,
  sms_enabled: false,
  push_enabled: false,
  offers_enabled: true,
  renewal_reminders_enabled: true,
  phone_e164: null,
}

export async function getNotificationPreferences(
  admin: SupabaseClient,
  userId: string
): Promise<NotificationPreferences> {
  const { data } = await admin
    .from('notification_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (!data) {
    return { user_id: userId, ...DEFAULTS }
  }

  return {
    user_id: userId,
    email_enabled: data.email_enabled !== false,
    sms_enabled: Boolean(data.sms_enabled),
    push_enabled: Boolean(data.push_enabled),
    offers_enabled: data.offers_enabled !== false,
    renewal_reminders_enabled: data.renewal_reminders_enabled !== false,
    phone_e164: data.phone_e164 ? String(data.phone_e164) : null,
  }
}

export async function upsertNotificationPreferences(
  client: SupabaseClient,
  userId: string,
  patch: Partial<Omit<NotificationPreferences, 'user_id'>>
): Promise<NotificationPreferences> {
  const current = await getNotificationPreferences(client, userId)
  const next = {
    user_id: userId,
    email_enabled: patch.email_enabled ?? current.email_enabled,
    sms_enabled: patch.sms_enabled ?? current.sms_enabled,
    push_enabled: patch.push_enabled ?? current.push_enabled,
    offers_enabled: patch.offers_enabled ?? current.offers_enabled,
    renewal_reminders_enabled:
      patch.renewal_reminders_enabled ?? current.renewal_reminders_enabled,
    phone_e164:
      patch.phone_e164 !== undefined ? patch.phone_e164 : current.phone_e164 || null,
    updated_at: new Date().toISOString(),
  }
  const { error } = await client.from('notification_preferences').upsert(next, {
    onConflict: 'user_id',
  })
  if (error) throw error
  return {
    user_id: userId,
    email_enabled: next.email_enabled,
    sms_enabled: next.sms_enabled,
    push_enabled: next.push_enabled,
    offers_enabled: next.offers_enabled,
    renewal_reminders_enabled: next.renewal_reminders_enabled,
    phone_e164: next.phone_e164,
  }
}
