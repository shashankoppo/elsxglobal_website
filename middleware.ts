/**
 * @module middleware
 *
 * Next.js Edge Middleware — Authentication, Authorisation & Request Guard
 * ========================================================================
 *
 * SECURITY MODEL
 * --------------
 * This middleware is the first line of server-side defence for all matched
 * routes. It enforces authentication and role-based access control (RBAC)
 * on every request before it reaches any page or API route handler.
 *
 * CRITICAL INVARIANT — JWT VERIFICATION:
 *   All auth decisions are based solely on `supabase.auth.getUser()`, which
 *   makes a network call to GoTrue to validate the JWT's HMAC signature.
 *   We NEVER decode the JWT locally (base64 + JSON.parse) for access control
 *   decisions. Local decoding does not verify the signature — an attacker
 *   could forge claims by sending a crafted base64-encoded payload.
 *
 * CRITICAL INVARIANT — PRIVILEGE SOURCE:
 *   Admin role is checked ONLY via `user.app_metadata.role`. The `app_metadata`
 *   field is set exclusively by the GoTrue admin API (server-side), and cannot
 *   be modified by the user. The `user_metadata` field IS user-editable via
 *   `supabase.auth.updateUser()` — it must NEVER be used for privilege checks.
 *
 * ROUTE PROTECTION MAP
 * --------------------
 * Routes matched by this middleware (see `config.matcher` at bottom):
 *
 *   /portal/*
 *     Requires: authenticated session (any role)
 *     If unauthenticated: redirect to /auth/login
 *
 *   /admin/*
 *     Requires: authenticated + isStaffAdmin() (master or scoped app_metadata role)
 *     If unauthenticated: redirect to /auth/login
 *     If authenticated but not staff admin: redirect to admin login
 *
 *   /api/admin/*
 *     Requires: isStaffAdmin() OR isValidAdminSecret(x-admin-secret header)
 *     Fine-grained action RBAC enforced inside the admin route handler (A-01)
 *     If neither: 403 JSON
 *
 *   /api/cloud/*
 *     Requires: authenticated session OR isValidAdminSecret()
 *     If neither: 401 JSON
 *
 *   /api/action-gateway/*
 *     Requires: authenticated session OR isValidAdminSecret()
 *     MCP + intent: authenticated tenant may POST (agent/API-first plane)
 *     Approvals mutations: additionally requires isMasterAdmin() or admin secret
 *     If unauthenticated: 401 JSON
 *
 * ADMIN SECRET AUTHENTICATION
 * ---------------------------
 * The `x-admin-secret` header allows server-to-server requests (e.g. Coolify
 * webhooks, internal services) to call admin APIs without a user JWT.
 * The secret is compared using `crypto.timingSafeEqual()` to prevent timing
 * attacks. It must match `process.env.ADMIN_SECRET`. If the env var is not
 * set, this fallback is disabled (returns false for all checks).
 *
 * PORTAL REDIRECT LOOP GUARD
 * --------------------------
 * The portal redirect checks `request.nextUrl.pathname` to ensure we do not
 * redirect a user who is already on /auth/login or /auth/*, preventing
 * infinite redirect loops when the session cookie is missing or expired.
 */

import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { buildPublicRedirectUrl } from '@/lib/http/origin'
import {
  isMasterAdminFromAppMetadata,
  isStaffAdminFromAppMetadata,
} from '@/lib/billing/adminPrivilege'
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '@/lib/supabase/auth-cookie'
import crypto from 'crypto'

// ----------------------------------------------------------------
// Admin checks: ONLY use app_metadata (server-set by GoTrue admin API).
// user_metadata is user-editable — NEVER use it for auth decisions.
// Single source of truth: lib/billing/adminPrivilege.ts (AGENTS.md 2.2).
// ----------------------------------------------------------------
function isMasterAdmin(user: Parameters<typeof isMasterAdminFromAppMetadata>[0] | null): boolean {
  if (!user) return false
  return isMasterAdminFromAppMetadata(user)
}

function isStaffAdmin(user: Parameters<typeof isStaffAdminFromAppMetadata>[0] | null): boolean {
  if (!user) return false
  return isStaffAdminFromAppMetadata(user)
}

// Timing-safe header secret comparison. NOTE: SUPABASE_SERVICE_ROLE_KEY
// is intentionally NOT a fallback — set ADMIN_SECRET explicitly.
function isValidAdminSecret(req: NextRequest): boolean {
  const configured = process.env.ADMIN_SECRET
  if (!configured) return false
  const header = req.headers.get('x-admin-secret')
  if (!header) return false
  try {
    const bufA = Buffer.from(header, 'utf8')
    const bufB = Buffer.from(configured, 'utf8')
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB)
  } catch {
    return false
  }
}

function internalGateway(): string {
  const configured = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  if (configured.startsWith('http://') && !/elsxglobal\.com/i.test(configured)) return configured;
  return 'http://api-gw:8000';
}

function previouslyMatchedPath(pathname: string): boolean {
  return (
    pathname.startsWith('/auth/v1/') ||
    pathname.startsWith('/rest/v1/') ||
    pathname.startsWith('/storage/v1/') ||
    pathname.startsWith('/realtime/v1/') ||
    pathname.startsWith('/portal') ||
    pathname === '/reseller' ||
    pathname.startsWith('/reseller/') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/api/admin') ||
    pathname.startsWith('/api/cloud') ||
    pathname.startsWith('/api/action-gateway') ||
    pathname.startsWith('/api/platform') ||
    pathname.startsWith('/api/vdr') ||
    pathname.startsWith('/api/deal-room')
  )
}

const resellerHosts = new Map<string, { slug: string | null; expires: number }>()
const tunnelHosts = new Map<string, { name: string | null; expires: number }>()

async function lookupResellerSlugForHost(host: string, anonKey: string | undefined): Promise<string | null> {
  if (!anonKey || !host) return null
  const hit = resellerHosts.get(host)
  if (hit && hit.expires > Date.now()) return hit.slug
  try {
    const res = await fetch(`${internalGateway()}/rest/v1/rpc/lookup_reseller_public_host`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_host: host }),
      signal: AbortSignal.timeout(2000),
    })
    if (!res.ok) return hit?.slug ?? null
    const json = await res.json()
    const slug = typeof json === 'string' && json ? json : null
    if (resellerHosts.size > 500) resellerHosts.clear()
    resellerHosts.set(host, { slug, expires: Date.now() + 60_000 })
    return slug
  } catch {
    return null
  }
}

async function lookupTunnelNameForHost(host: string, anonKey: string | undefined, origin: string): Promise<string | null> {
  if (!host) return null
  const hit = tunnelHosts.get(host)
  if (hit && hit.expires > Date.now()) return hit.name
  let name: string | null = null
  if (anonKey) {
    try {
      const res = await fetch(`${internalGateway()}/rest/v1/rpc/lookup_tunnel_public_host`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_host: host }),
        signal: AbortSignal.timeout(2000),
      })
      if (res.ok) {
        const json = await res.json()
        name = typeof json === 'string' && json ? json : null
      }
    } catch {
      name = null
    }
  }
  if (!name) {
    try {
      const lookup = new URL('/api/tunnel-ingress-lookup/', origin)
      lookup.searchParams.set('host', host)
      const res = await fetch(lookup, { signal: AbortSignal.timeout(2000) })
      if (res.ok) {
        const json = await res.json()
        name = typeof json?.name === 'string' && json.name ? json.name : null
      }
    } catch {
      name = hit?.name ?? null
    }
  }
  if (tunnelHosts.size > 500) tunnelHosts.clear()
  tunnelHosts.set(host, { name, expires: Date.now() + 15_000 })
  return name
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  if (
    pathname === '/da_DK' ||
    pathname.startsWith('/da_DK/') ||
    pathname === '/blog/tech-1' ||
    pathname.startsWith('/blog/tech-1/')
  ) {
    return new NextResponse('Gone', {
      status: 410,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=86400' },
    })
  }
  // Do not canonicalize host here. Cloudflare already 308s elsxglobal.com → www.
  // Origin Host / x-forwarded-host can be rewritten to the apex or an internal
  // name after TLS termination, which 308s https://www.elsxglobal.com to itself.
  const { readVaultModule, moduleApiAllowed } = await import('@/lib/platform/vaultModule')
  const vaultModule = readVaultModule()
  if (vaultModule && pathname.startsWith('/api/') && !moduleApiAllowed(pathname, vaultModule)) {
    return NextResponse.json(
      { error: 'This instance is licensed for a single module.' },
      { status: 403 }
    )
  }
  if (
    pathname.startsWith('/api/checkout') ||
    pathname.startsWith('/api/payments') ||
    pathname.startsWith('/api/razorpay') ||
    pathname.startsWith('/api/webhooks')
  ) {
    const { consumeRateLimitAsync, clientIpFromHeaders, PAYMENT_RATE_LIMIT, CHECKOUT_RATE_LIMIT, WEBHOOK_RATE_LIMIT } =
      await import('@/lib/http/rateLimit')
    const ip = clientIpFromHeaders(request.headers)
    const budget = pathname.startsWith('/api/webhooks')
      ? WEBHOOK_RATE_LIMIT
      : pathname.startsWith('/api/checkout')
        ? { limit: Math.max(CHECKOUT_RATE_LIMIT.limit, 60), windowMs: CHECKOUT_RATE_LIMIT.windowMs }
        : { limit: Math.max(PAYMENT_RATE_LIMIT.limit, 60), windowMs: PAYMENT_RATE_LIMIT.windowMs }
    const limited = await consumeRateLimitAsync(`${pathname}:${ip}`, budget)
    if (!limited.ok) {
      return NextResponse.json(
        { error: 'Too many requests. Retry shortly.' },
        { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
      )
    }
  }
  // Runtime proxy. next.config rewrites are frozen at image build and can point
  // at the public site if Coolify injected that URL. This uses the live env.
  if (
    pathname.startsWith('/auth/v1/') ||
    pathname.startsWith('/rest/v1/') ||
    pathname.startsWith('/storage/v1/') ||
    pathname.startsWith('/realtime/v1/')
  ) {
    // Per-visitor budget. The internal gateway only sees the app container.
    const { consumeRateLimitAsync, clientIpFromHeaders, PUBLIC_DATA_RATE_LIMIT } = await import('@/lib/http/rateLimit')
    const visitor = request.headers.get('cf-connecting-ip')?.trim() || clientIpFromHeaders(request.headers)
    const limited = await consumeRateLimitAsync(`data:${visitor}`, PUBLIC_DATA_RATE_LIMIT)
    if (!limited.ok) {
      return NextResponse.json(
        { code: 'GATEWAY_429', message: 'Too many requests. Retry shortly.' },
        { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
      )
    }
    const target = new URL(`${pathname}${request.nextUrl.search}`, internalGateway())
    return NextResponse.rewrite(target)
  }

  // Mitigate CVE-2025-29927 class attacks: never trust inbound middleware bypass headers
  const inboundHeaders = new Headers(request.headers)
  inboundHeaders.delete('x-middleware-subrequest')
  inboundHeaders.delete('x-middleware-subrequest-id')
  // PR-C: Edge must not import Node crypto. Pass the header through; Node routes
  // verify Ed25519 and bind it to getUser(). Privilege never comes from this header.
  // (Importing signedContext here previously 500'd /portal and /admin.)
  // PR-E: mint/propagate correlation id (Edge-safe; Web Crypto only)
  const { resolveCorrelationId, getCorrelationHeaderName } = await import('@/lib/core/correlation-edge')
  const correlationId = resolveCorrelationId(inboundHeaders.get(getCorrelationHeaderName()))
  inboundHeaders.set(getCorrelationHeaderName(), correlationId)

  let supabaseResponse = NextResponse.next({
    request: { headers: inboundHeaders },
  })
  supabaseResponse.headers.set(getCorrelationHeaderName(), correlationId)

  // Prefer internal Docker gateway — NEVER hairpin via NEXT_PUBLIC public URL
  // (public URL from inside the container causes flaky getUser → instant logout).
  const supabaseUrl = internalGateway()
  const rawAnonKey =
    (process.env.ANON_KEY && !process.env.ANON_KEY.includes('placeholder')
      ? process.env.ANON_KEY
      : undefined) || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const anonKey = rawAnonKey && !rawAnonKey.includes('placeholder') ? rawAnonKey : undefined

  if (!anonKey) {
    console.error('CRITICAL: NEXT_PUBLIC_SUPABASE_ANON_KEY is not set')
  }

  const requestHost =
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    request.headers.get('host') ||
    request.nextUrl.hostname
  const authCookieOptions = getAuthCookieOptions(requestHost)

  const { isPlatformHostname, bareHostname } = await import('@/lib/modules/reseller/hosts')
  if (!isPlatformHostname(requestHost)) {
    const skipRewrite =
      pathname.startsWith('/api') ||
      pathname.startsWith('/portal') ||
      pathname.startsWith('/admin') ||
      pathname.startsWith('/vaulthost') ||
      pathname.startsWith('/auth') ||
      pathname.startsWith('/rest') ||
      pathname.startsWith('/storage') ||
      pathname.startsWith('/realtime') ||
      pathname.startsWith('/_next') ||
      pathname.startsWith('/reseller') ||
      pathname.startsWith('/r/') ||
      pathname.startsWith('/t/') ||
      pathname.startsWith('/w/') ||
      pathname.startsWith('/c/') ||
      pathname.startsWith('/p/') ||
      pathname.startsWith('/s/') ||
      pathname.startsWith('/tunnel-ingress')
    if (!skipRewrite) {
      const host = bareHostname(requestHost)
      const slug = await lookupResellerSlugForHost(host, anonKey)
      if (slug) {
        const url = request.nextUrl.clone()
        url.pathname = `/r/${slug}/`
        const rewritten = NextResponse.rewrite(url)
        rewritten.headers.set(getCorrelationHeaderName(), correlationId)
        return rewritten
      }
      const tunnelName = await lookupTunnelNameForHost(host, anonKey, request.nextUrl.origin)
      if (tunnelName) {
        const url = request.nextUrl.clone()
        const suffix = pathname === '/' ? '/' : pathname.endsWith('/') ? pathname : `${pathname}/`
        url.pathname = `/tunnel-ingress${suffix === '/' ? '/' : suffix}`
        const rewritten = NextResponse.rewrite(url)
        rewritten.headers.set(getCorrelationHeaderName(), correlationId)
        return rewritten
      }
    }
  }
  // Only guarded surfaces need a verified user here. Other API routes verify their own callers.
  if (!previouslyMatchedPath(pathname)) {
    return supabaseResponse
  }

  // ── Get VERIFIED user from GoTrue ────────────────────────────────
  // This is the ONLY source of truth for auth decisions.
  // We do NOT fall back to unverified JWT cookie parsing for access control.
  let user: any = null
  let supabase: ReturnType<typeof createServerClient> | null = null
  const hasSessionCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith(AUTH_COOKIE_NAME) || /^sb-(elsxglobal|api-gw)-auth-token/.test(c.name))
  if (anonKey && hasSessionCookie) {
    supabase = createServerClient(supabaseUrl, anonKey, {
      cookieOptions: authCookieOptions,
      cookies: {
        getAll() {
          const all = request.cookies.getAll()
          const hasAuthToken = all.some((c) => c.name.startsWith(AUTH_COOKIE_NAME))
          if (!hasAuthToken) {
            const legacy = all.filter(
              (c) =>
                c.name.startsWith('sb-elsxglobal-auth-token') ||
                c.name.startsWith('sb-api-gw-auth-token')
            )
            if (legacy.length > 0) {
              return [
                ...all,
                ...legacy.map((c) => ({
                  name: c.name.replace(
                    /^sb-(elsxglobal|api-gw)-auth-token/,
                    AUTH_COOKIE_NAME
                  ),
                  value: c.value,
                })),
              ]
            }
          }
          return all
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          inboundHeaders.set('cookie', request.headers.get('cookie') || '')
          supabaseResponse = NextResponse.next({ request: { headers: inboundHeaders } })
          supabaseResponse.headers.set(getCorrelationHeaderName(), correlationId)
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...authCookieOptions,
              ...options,
            })
          )
        },
      },
    })

    // Retry getUser — sidebar Link prefetch storms can briefly overwhelm GoTrue /
    // api-gw and a single failure was treating the admin as logged out (redirect loop).
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { data: authData, error: authError } = await supabase.auth.getUser()
        if (authData?.user) {
          user = authData.user
          break
        }
        // Invalid/expired session — do not retry
        if (authError && /invalid|expired|missing|session/i.test(authError.message || '')) {
          break
        }
      } catch {
        // Network blip — retry
      }
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 50 * (attempt + 1)))
      }
    }
  }

  const loginReturnPath = `${pathname}${request.nextUrl.search || ''}`

  // ── 0. Reseller office (session required; public storefront is /r/*) ─
  if (pathname.startsWith('/reseller') && !user) {
    const redirectUrl = buildPublicRedirectUrl('/portal/login', request.headers, request.url, '/portal/login')
    redirectUrl.searchParams.set('redirect', loginReturnPath)
    return NextResponse.redirect(redirectUrl)
  }

  // ── 1. Customer Portal ───────────────────────────────────────────
  const isPortalRoute = pathname.startsWith('/portal')
  const isPortalAuthRoute =
    pathname.startsWith('/portal/login') ||
    pathname.startsWith('/portal/signup') ||
    pathname.startsWith('/portal/forgot-password') ||
    pathname.startsWith('/portal/reset-password')

  if (isPortalRoute && !isPortalAuthRoute && !user) {
    const redirectUrl = buildPublicRedirectUrl('/portal/login', request.headers, request.url, '/portal/login')
    redirectUrl.searchParams.set('redirect', loginReturnPath)
    return NextResponse.redirect(redirectUrl)
  }

  // Recovery must stay on this page even after the reset link creates a session.
  // Otherwise the new session is bounced to the portal and the form never appears.
  const portalMfaPending = request.nextUrl.searchParams.get('mfa') === '1'
  if (isPortalAuthRoute && user && !pathname.startsWith('/portal/reset-password') && !portalMfaPending) {
    const rawTarget = request.nextUrl.searchParams.get('redirect') || '/portal'
    // Guard against redirect loops (e.g. ?redirect=/portal/login)
    const isLoop =
      rawTarget.startsWith('/portal/login') ||
      rawTarget.startsWith('/portal/signup') ||
      rawTarget.startsWith('/portal/forgot-password') ||
      rawTarget.startsWith('/portal/reset-password')
    return NextResponse.redirect(
      buildPublicRedirectUrl(isLoop ? '/portal' : rawTarget, request.headers, request.url, '/portal')
    )
  }

  // ── 2. Admin UI ──────────────────────────────────────────────────
  const isAdminRoute = pathname.startsWith('/admin')
  const isAdminPublicRoute =
    pathname.startsWith('/admin/login') ||
    pathname.startsWith('/admin/setup') ||
    pathname.startsWith('/admin/reset')

  if (isAdminRoute && !isAdminPublicRoute) {
    if (!user || !isStaffAdmin(user)) {
      return NextResponse.redirect(
        buildPublicRedirectUrl('/admin/login', request.headers, request.url, '/admin/login')
      )
    }
  }

  // MFA-enrolled sessions must complete AAL2 before portal or admin surfaces.
  if (user && supabase && ((isPortalRoute && !isPortalAuthRoute) || (isAdminRoute && !isAdminPublicRoute))) {
    try {
      const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aal.data?.nextLevel === 'aal2' && aal.data?.currentLevel !== 'aal2') {
        const loginPath = isAdminRoute ? '/admin/login' : '/portal/login'
        const redirectUrl = buildPublicRedirectUrl(loginPath, request.headers, request.url, loginPath)
        redirectUrl.searchParams.set('redirect', loginReturnPath)
        redirectUrl.searchParams.set('mfa', '1')
        return NextResponse.redirect(redirectUrl)
      }
    } catch {
      /* AAL probe failure does not invent a session; existing getUser() gate remains */
    }
  }

  if (pathname.startsWith('/admin/login') && user && isStaffAdmin(user) && request.nextUrl.searchParams.get('mfa') !== '1') {
    return NextResponse.redirect(
      buildPublicRedirectUrl('/admin/backend/', request.headers, request.url, '/admin/backend/')
    )
  }

  const sessionMfaRequired = async () => {
    if (!user || !supabase) return false
    try {
      const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      return aal.data?.nextLevel === 'aal2' && aal.data?.currentLevel !== 'aal2'
    } catch {
      return false
    }
  }

  // ── 3. Admin API (/api/admin/*) — /api/admin-setup NOT matched ───
  if (pathname.startsWith('/api/admin/') || pathname === '/api/admin') {
    if (!isValidAdminSecret(request)) {
      if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      if (!isStaffAdmin(user)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      if (await sessionMfaRequired()) {
        return NextResponse.json({ error: 'Authenticator verification required' }, { status: 401 })
      }
    }
  }

  // ── 4. Cloud API (/api/cloud/*) ──────────────────────────────────
  // Requires verified session OR explicit admin secret. Bearer token alone is not sufficient.
  if (pathname.startsWith('/api/cloud')) {
    if (!user && !isValidAdminSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (user && !isValidAdminSecret(request) && (await sessionMfaRequired())) {
      return NextResponse.json({ error: 'Authenticator verification required' }, { status: 401 })
    }
  }

  // ── 5. Action Gateway (/api/action-gateway/*) ───────────────────
  if (pathname.startsWith('/api/action-gateway')) {
    if (!user && !isValidAdminSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (user && !isValidAdminSecret(request) && (await sessionMfaRequired())) {
      return NextResponse.json({ error: 'Authenticator verification required' }, { status: 401 })
    }
    // Dual-control approvals only — MCP/intent stay available to authenticated tenants
    const isApprovalsMutation =
      pathname.startsWith('/api/action-gateway/approvals') && request.method !== 'GET'
    if (isApprovalsMutation && !isValidAdminSecret(request) && !isMasterAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden: Admin required' }, { status: 403 })
    }
  }

  // ── 6. Platform orchestration catalog (/api/platform/*) ─────────
  if (pathname.startsWith('/api/platform')) {
    if (!user && !isValidAdminSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (user && !isValidAdminSecret(request) && (await sessionMfaRequired())) {
      return NextResponse.json({ error: 'Authenticator verification required' }, { status: 401 })
    }
  }

  if (
    user &&
    pathname.startsWith('/api/portal') &&
    !pathname.startsWith('/api/portal/contact') &&
    (await sessionMfaRequired())
  ) {
    return NextResponse.json({ error: 'Authenticator verification required' }, { status: 401 })
  }

  const isShareRedeem = pathname.startsWith('/api/vdr/share')
  if (
    user &&
    !isShareRedeem &&
    (pathname.startsWith('/api/vdr') || pathname.startsWith('/api/deal-room') || pathname.startsWith('/reseller'))
  ) {
    if (await sessionMfaRequired()) {
      if (pathname.startsWith('/reseller')) {
        const redirectUrl = buildPublicRedirectUrl('/portal/login', request.headers, request.url, '/portal/login')
        redirectUrl.searchParams.set('redirect', loginReturnPath)
        redirectUrl.searchParams.set('mfa', '1')
        return NextResponse.redirect(redirectUrl)
      }
      return NextResponse.json({ error: 'Authenticator verification required' }, { status: 401 })
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/auth/v1/:path*',
    '/rest/v1/:path*',
    '/storage/v1/:path*',
    '/realtime/v1/:path*',
    '/portal/:path*',
    '/reseller',
    '/reseller/:path*',
    '/admin/:path*',
    '/api/admin/:path*',
    '/api/cloud/:path*',
    '/api/action-gateway/:path*',
    '/api/platform/:path*',
    '/api/checkout/:path*',
    '/api/payments/:path*',
    '/api/razorpay/:path*',
    '/api/webhooks/:path*',
    '/api/vdr/:path*',
    '/api/deal-room/:path*',
    '/api/v1/:path*',
    '/api/health',
    '/',
    '/r/:path*',
    '/((?!_next/static|_next/image|favicon.ico|favicon.svg).*)',
  ],
}
