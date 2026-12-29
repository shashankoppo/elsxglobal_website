/** Pull a console login and password out of staff notes so the portal can show them as fields. */

const LOGIN_LINE = /^(?:user\s*id|console\s*login|login|user)\s*[:\-]\s*(.+)$/i
const PASS_LINE = /^(?:pass(?:word|wd)?|pwd)\s*[:\-]\s*(.+)$/i

export type AccessFields = {
  login: string
  password: string
  remainder: string
}

export function parseAccessNotes(notes: unknown): AccessFields {
  const text = typeof notes === 'string' ? notes : ''
  let login = ''
  let password = ''
  const rest: string[] = []
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const loginMatch = trimmed.match(LOGIN_LINE)
    const passMatch = trimmed.match(PASS_LINE)
    if (loginMatch) login = loginMatch[1].trim()
    else if (passMatch) password = passMatch[1].trim()
    else rest.push(trimmed)
  }
  return { login, password, remainder: rest.join('\n') }
}

export function resolveAccessFields(input: {
  notes?: unknown
  password?: unknown
  login?: unknown
}): AccessFields {
  const parsed = parseAccessNotes(input.notes)
  const login = parsed.login || (typeof input.login === 'string' ? input.login.trim() : '')
  const password = parsed.password || (typeof input.password === 'string' ? input.password.trim() : '')
  return { login, password, remainder: parsed.remainder }
}

/** Web console (Guacamole) login. Never falls back to the server SSH login. */
export function resolveConsoleAccess(row: Record<string, unknown>): { login: string; password: string } {
  return {
    login: typeof row.console_username === 'string' ? row.console_username.trim() : '',
    password: typeof row.console_password === 'string' ? row.console_password : '',
  }
}

/** Server SSH/RDP login. With a separate console login, the stored server columns win over notes. */
export function resolveServerAccess(row: Record<string, unknown>): AccessFields {
  const access = resolveAccessFields({
    notes: row.manual_setup_notes,
    password: row.password,
    login: row.username,
  })
  const consoleAccess = resolveConsoleAccess(row)
  if (!consoleAccess.login && !consoleAccess.password) return access
  const login = typeof row.username === 'string' ? row.username.trim() : ''
  const password = typeof row.password === 'string' ? row.password.trim() : ''
  return { ...access, login: login || access.login, password: password || access.password }
}

/** Normalize staff-entered console credentials for a hosting_services write. */
export function consoleCredentialUpdates(payload: Record<string, unknown>): Record<string, string | null> {
  const out: Record<string, string | null> = {}
  if (payload.console_username !== undefined) {
    const value = typeof payload.console_username === 'string' ? payload.console_username.trim() : ''
    out.console_username = value.slice(0, 256) || null
  }
  if (payload.console_password !== undefined) {
    const value = typeof payload.console_password === 'string' ? payload.console_password : ''
    out.console_password = value.trim() ? value.slice(0, 512) : null
  }
  return out
}

export const STATIC_IP_ABSENT = 'Not included'
export const STATIC_IP_HINT = 'A static IPv4 is an optional add-on. This server is reached through Guacamole.'
