import { NextResponse } from 'next/server'
// The client you created from the Server-Side Auth instructions
import { createClient } from '@/lib/supabase/server'
import { buildPublicRedirectUrl } from '@/lib/http/origin'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/portal'

  if (code) {
    const supabase = createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      const { data } = await supabase.auth.getUser()
      if (data.user) {
        const created = data.user.created_at ? new Date(data.user.created_at).getTime() : 0
        if (created && Date.now() - created < 24 * 60 * 60 * 1000) {
          try {
            const { getServiceRoleClient } = await import('@/lib/supabase/service-role')
            const { publishBusEvent } = await import('@/lib/bus/eventBus')
            await publishBusEvent(getServiceRoleClient(), {
              channel: 'res.users',
              eventType: 'user.signup',
              modelId: 'res.users',
              recordId: data.user.id,
              actorUserId: data.user.id,
              payload: {
                email: data.user.email,
                name: data.user.user_metadata?.full_name || data.user.email,
                userId: data.user.id,
                source: 'signup',
              },
            })
          } catch {
            /* welcome automation runs when tables exist */
          }
        }
      }
      return NextResponse.redirect(
        buildPublicRedirectUrl(next, request.headers, request.url, '/portal')
      )
    }
  }

  return NextResponse.redirect(
    buildPublicRedirectUrl('/auth/auth-code-error', request.headers, request.url, '/auth/auth-code-error')
  )
}
