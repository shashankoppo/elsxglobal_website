/**
 * Guacamole access helpers.
 *
 * Preferred production pattern for this stack: Link-out / subdomain gateway.
 * Guacamole runs on its own host (GUACAMOLE_PUBLIC_URL). The portal launches
 * sessions by opening that URL after the customer is authenticated here.
 * Optional iframe embed is gated by GUACAMOLE_EMBED_ENABLED=true because
 * framing Guacamole sessions is fragile (cookies, CSP, SSO).
 */

export type GuacamoleLaunch = {
  url: string | null
  mode: 'link' | 'embed' | 'none'
  reason?: string
}

import { rememberedPlatformControls } from '@/lib/platform/controlCache';

const DEFAULT_GUACAMOLE_PUBLIC_URL = 'https://lab.elsxglobal.com/guacamole'

/** Console is served at lab.elsxglobal.com/guacamole. Correct the common misspelling and a bare host. */
export function normalizeGuacamoleUrl(value: string): string {
  const trimmed = value.trim().replace(/guacamoloe/gi, 'guacamole')
  if (!trimmed) return DEFAULT_GUACAMOLE_PUBLIC_URL
  try {
    const url = new URL(trimmed)
    if (url.hostname === 'lab.elsxglobal.com' && (url.pathname === '/' || url.pathname === '')) {
      url.pathname = '/guacamole'
    }
    return url.toString().replace(/\/+$/, '')
  } catch {
    return trimmed.replace(/\/+$/, '')
  }
}

export function getGuacamolePublicUrl(): string {
  const saved = rememberedPlatformControls().guacamole_public_url?.trim();
  return normalizeGuacamoleUrl(
    saved ||
      process.env.GUACAMOLE_PUBLIC_URL ||
      process.env.NEXT_PUBLIC_GUACAMOLE_URL ||
      DEFAULT_GUACAMOLE_PUBLIC_URL
  )
}


export function guacamoleConfigured(): boolean {
  return guacamoleExplicitlyConfigured()
}

/** True only when Coolify/platform controls set a public Guacamole URL. The in-code lab default is not configuration. */
export function guacamoleExplicitlyConfigured(): boolean {
  const saved = rememberedPlatformControls().guacamole_public_url?.trim();
  return Boolean(
    saved ||
      process.env.GUACAMOLE_PUBLIC_URL?.trim() ||
      process.env.NEXT_PUBLIC_GUACAMOLE_URL?.trim()
  );
}

export function guacamoleEmbedEnabled(): boolean {
  return process.env.GUACAMOLE_EMBED_ENABLED === 'true'
}

/** Staff-saved http(s) console URL, including a Guacamole homepage pasted onto this service. */
export function normalizeSavedConsoleUrl(value: unknown): string | null {
  let raw = String(value || '').trim()
  if (!raw) return null
  if (!/^https?:\/\//i.test(raw) && /^[\w.-]+([:/?#].*)?$/i.test(raw)) raw = `https://${raw}`
  if (!/^https?:\/\//i.test(raw)) return null
  try {
    const normalized = normalizeGuacamoleUrl(raw)
    const url = new URL(normalized)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return normalized
  } catch {
    return null
  }
}

export function isLaunchableConsoleUrl(value: unknown): boolean {
  return Boolean(normalizeSavedConsoleUrl(value))
}

/** True when the URL opens a specific console session, not the generic Guacamole homepage. */
export function isBoundConsoleUrl(value: unknown): boolean {
  const normalized = normalizeSavedConsoleUrl(value)
  if (!normalized) return false
  try {
    const url = new URL(normalized)
    if ((url.hash || '').includes('/client/')) return true
    if (url.searchParams.get('connection') || url.searchParams.get('id')) return true
    const path = url.pathname.replace(/\/+$/, '') || '/'
    return path !== '/guacamole' && path !== '/'
  } catch {
    return false
  }
}

/**
 * Build a customer-facing console URL.
 * Accepts an absolute Guacamole client URL, or a connection id/name to append.
 * A bare gateway URL is not a bound session for this server.
 */
export function buildGuacamoleLaunchUrl(input: {
  absoluteUrl?: string | null
  connectionId?: string | null
}): string | null {
  const absolute = normalizeSavedConsoleUrl(input.absoluteUrl)
  const connectionId = String(input.connectionId || '').trim()
  if (absolute) return absolute

  if (!connectionId) return null
  const base = getGuacamolePublicUrl()
  if (!base) return null

  // Standard Guacamole webapp client hash route.
  const encoded = encodeURIComponent(connectionId)
  if (base.includes('/#/')) return `${base.replace(/\/$/, '')}/client/${encoded}`
  return `${base}/#/client/${encoded}`
}

export function resolveServiceConsole(service: {
  web_console_url?: string | null
  access_endpoints?: Record<string, unknown> | null
  specs_json?: Record<string, unknown> | null
}): GuacamoleLaunch {
  const specs = service.specs_json && typeof service.specs_json === 'object' ? service.specs_json : {}
  const endpoints =
    service.access_endpoints && typeof service.access_endpoints === 'object'
      ? service.access_endpoints
      : {}

  const absolute =
    service.web_console_url ||
    (typeof endpoints.web_console === 'string' ? endpoints.web_console : null) ||
    (typeof endpoints.guacamole === 'string' ? endpoints.guacamole : null) ||
    (typeof specs.guacamole_url === 'string' ? specs.guacamole_url : null)

  const connectionId =
    (typeof specs.guacamole_connection_id === 'string' && specs.guacamole_connection_id) ||
    (typeof specs.guacamole_connection === 'string' && specs.guacamole_connection) ||
    null

  const absoluteUrl = normalizeSavedConsoleUrl(absolute)
  if (!absoluteUrl && !connectionId) {
    return {
      url: null,
      mode: 'none',
      reason: guacamoleExplicitlyConfigured()
        ? 'No console URL or Guacamole connection id on this service yet.'
        : 'GUACAMOLE_PUBLIC_URL is not set on the app.',
    }
  }
  if (!absoluteUrl && connectionId && !guacamoleExplicitlyConfigured()) {
    return {
      url: null,
      mode: 'none',
      reason: 'GUACAMOLE_PUBLIC_URL is not set on the app.',
    }
  }

  const url = buildGuacamoleLaunchUrl({ absoluteUrl, connectionId })
  if (!url) {
    return {
      url: null,
      mode: 'none',
      reason: guacamoleExplicitlyConfigured()
        ? 'No console URL or Guacamole connection id on this service yet.'
        : 'GUACAMOLE_PUBLIC_URL is not set on the app.',
    }
  }

  return {
    url,
    mode: guacamoleEmbedEnabled() ? 'embed' : 'link',
  }
}
