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

export const STATIC_IP_ABSENT = 'Not included'
export const STATIC_IP_HINT = 'A static IPv4 is an optional add-on. This server is reached through Guacamole.'
