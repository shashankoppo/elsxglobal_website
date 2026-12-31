const PIN_KEY = 'elsx-portal-pins';
const VISIT_KEY = 'elsx-portal-visits';
const RAIL_KEY = 'elsx-portal-rail-collapsed';
const MAX_PINS = 8;
const MAX_VISITS = 8;

export type PortalVisit = { href: string; label: string; at: number };

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota or private mode */
  }
}

export function readPortalPins(): string[] {
  const pins = readJson<string[]>(PIN_KEY, []);
  return Array.isArray(pins) ? pins.filter((href) => typeof href === 'string').slice(0, MAX_PINS) : [];
}

export function writePortalPins(hrefs: string[]): string[] {
  const next = [...new Set(hrefs.filter(Boolean))].slice(0, MAX_PINS);
  writeJson(PIN_KEY, next);
  return next;
}

export function togglePortalPin(href: string): string[] {
  const pins = readPortalPins();
  if (pins.includes(href)) return writePortalPins(pins.filter((item) => item !== href));
  return writePortalPins([href, ...pins]);
}

export function readPortalVisits(): PortalVisit[] {
  const visits = readJson<PortalVisit[]>(VISIT_KEY, []);
  if (!Array.isArray(visits)) return [];
  return visits
    .filter((row) => row && typeof row.href === 'string' && typeof row.label === 'string')
    .slice(0, MAX_VISITS);
}

export function recordPortalVisit(visit: { href: string; label: string }): PortalVisit[] {
  const href = visit.href.replace(/\/+$/, '') || '/portal';
  if (href.startsWith('/portal/login') || href.startsWith('/portal/signup')) return readPortalVisits();
  const next = [{ href, label: visit.label, at: Date.now() }, ...readPortalVisits().filter((row) => row.href !== href)].slice(
    0,
    MAX_VISITS
  );
  writeJson(VISIT_KEY, next);
  return next;
}

export function readPortalRailCollapsed(): boolean {
  return readJson<boolean>(RAIL_KEY, false) === true;
}

export function writePortalRailCollapsed(collapsed: boolean) {
  writeJson(RAIL_KEY, collapsed);
}
