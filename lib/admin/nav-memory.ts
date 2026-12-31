const PIN_KEY = 'admin-nav-pins';
const VISIT_KEY = 'admin-nav-visits';
const RAIL_KEY = 'admin-nav-rail-collapsed';
const MAX_PINS = 8;
const MAX_VISITS = 8;

export type AdminVisit = { id: string; href: string; label: string; at: number };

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

export function readAdminPins(): string[] {
  const pins = readJson<string[]>(PIN_KEY, []);
  return Array.isArray(pins) ? pins.filter((id) => typeof id === 'string').slice(0, MAX_PINS) : [];
}

export function writeAdminPins(ids: string[]): string[] {
  const next = [...new Set(ids.filter(Boolean))].slice(0, MAX_PINS);
  writeJson(PIN_KEY, next);
  return next;
}

export function toggleAdminPin(id: string): string[] {
  const pins = readAdminPins();
  if (pins.includes(id)) return writeAdminPins(pins.filter((item) => item !== id));
  return writeAdminPins([id, ...pins]);
}

export function readAdminVisits(): AdminVisit[] {
  const visits = readJson<AdminVisit[]>(VISIT_KEY, []);
  if (!Array.isArray(visits)) return [];
  return visits.filter((row) => row && typeof row.id === 'string' && typeof row.href === 'string').slice(0, MAX_VISITS);
}

export function recordAdminVisit(visit: { id: string; href: string; label: string }): AdminVisit[] {
  if (!visit.id || visit.href.includes('/admin/login')) return readAdminVisits();
  const next = [{ ...visit, at: Date.now() }, ...readAdminVisits().filter((row) => row.id !== visit.id)].slice(0, MAX_VISITS);
  writeJson(VISIT_KEY, next);
  return next;
}

export function readAdminRailCollapsed(): boolean {
  return readJson<boolean>(RAIL_KEY, false) === true;
}

export function writeAdminRailCollapsed(collapsed: boolean) {
  writeJson(RAIL_KEY, collapsed);
}
