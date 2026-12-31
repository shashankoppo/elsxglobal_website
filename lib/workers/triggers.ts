/** Stored worker cron/queue/HTTP triggers. Cron fires on this control plane; queue consumers stay later. */

import { isBindingUuid } from '@/lib/workers/bindings';

export const DESK_TRIGGER_TYPES = ['cron', 'queue', 'http'] as const;
export type DeskTriggerType = (typeof DESK_TRIGGER_TYPES)[number];

const TRIGGER_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/;
const CRON_FIELD_RE = /^[A-Za-z0-9*,/\-]+$/;

export const CRON_PRESETS = [
  { id: 'every-minute', label: 'Every minute', expression: '* * * * *' },
  { id: 'hourly', label: 'Hourly', expression: '0 * * * *' },
  { id: 'daily', label: 'Daily 00:00 UTC', expression: '0 0 * * *' },
  { id: 'weekly', label: 'Weekly Sunday 00:00 UTC', expression: '0 0 * * 0' },
] as const;

export type StoredWorkerTrigger = {
  id: string;
  workerId: string;
  type: DeskTriggerType;
  name: string;
  scheduleOrResource: string;
  enabled: boolean;
  status: 'stored_not_scheduled' | 'cron_scheduled' | 'http_on_deployment' | 'disabled';
  statusLabel: string;
  createdAt: string;
  updatedAt: string;
  lastFiredAt: string | null;
  lastStatusCode: number | null;
  lastError: string | null;
  nextDueAt: string | null;
  implicit?: boolean;
};

export function triggerScheduleCopy() {
  return {
    scheduled: true,
    runner: true,
    status: 'cron_scheduled' as const,
    detail:
      'Cron triggers fire /w/<name>/ on this control plane when the expression matches. HTTP triggers gate public /w/<name>/ requests. Queue consumers are still later. This is not a global isolate fleet.',
  };
}

export function sanitizeTriggerType(raw: unknown): DeskTriggerType | null {
  const value = String(raw || '')
    .trim()
    .toLowerCase();
  if (value === 'cron' || value === 'schedule') return 'cron';
  if (value === 'queue') return 'queue';
  if (value === 'http' || value === 'route') return 'http';
  return null;
}

export function sanitizeTriggerName(raw: unknown, fallback: string): string | null {
  const input = String(raw || fallback || '')
    .trim()
    .replace(/\s+/g, '-');
  if (!TRIGGER_NAME_RE.test(input)) return null;
  return input;
}

export function sanitizeCronExpression(raw: unknown): string | null {
  const value = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!value || value.length > 80) return null;
  const fields = value.split(' ');
  if (fields.length !== 5 && fields.length !== 6) return null;
  if (fields.some((field) => !CRON_FIELD_RE.test(field))) return null;
  return value;
}

export function cronFieldMatches(field: string, value: number, min: number, max: number): boolean {
  if (field === '*') return true;
  for (const part of field.split(',')) {
    const stepSplit = part.split('/');
    const range = stepSplit[0] || '*';
    const step = stepSplit[1] ? Number(stepSplit[1]) : 1;
    if (!Number.isFinite(step) || step < 1) return false;
    let start = min;
    let end = max;
    if (range !== '*') {
      if (range.includes('-')) {
        const [a, b] = range.split('-').map((item) => Number(item));
        if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
        start = a;
        end = b;
      } else {
        const exact = Number(range);
        if (!Number.isFinite(exact)) return false;
        start = exact;
        end = exact;
      }
    }
    if (value < start || value > end) continue;
    if ((value - start) % step === 0) return true;
  }
  return false;
}

export function cronMatches(expression: string, at: Date): boolean {
  const fields = expression.trim().split(/\s+/);
  const five = fields.length === 6 ? fields.slice(1) : fields;
  if (five.length !== 5) return false;
  const minute = at.getUTCMinutes();
  const hour = at.getUTCHours();
  const day = at.getUTCDate();
  const month = at.getUTCMonth() + 1;
  const weekday = at.getUTCDay();
  return (
    cronFieldMatches(five[0], minute, 0, 59) &&
    cronFieldMatches(five[1], hour, 0, 23) &&
    cronFieldMatches(five[2], day, 1, 31) &&
    cronFieldMatches(five[3], month, 1, 12) &&
    cronFieldMatches(five[4], weekday, 0, 6)
  );
}

export function nextCronFire(expression: string, from = new Date()): Date | null {
  if (!sanitizeCronExpression(expression)) return null;
  const start = new Date(from.getTime());
  start.setUTCSeconds(0, 0);
  start.setUTCMinutes(start.getUTCMinutes() + 1);
  for (let i = 0; i < 366 * 24 * 60; i += 1) {
    const at = new Date(start.getTime() + i * 60_000);
    if (cronMatches(expression, at)) return at;
  }
  return null;
}

export function httpTriggerPath(workerName: string): string {
  return `/w/${workerName}/`;
}

function triggerEnabled(rowEnabled: unknown): boolean {
  if (rowEnabled === false || rowEnabled === 'false' || rowEnabled === 0 || rowEnabled === 'f') return false;
  return true;
}

function statusFor(type: DeskTriggerType, enabled: boolean): StoredWorkerTrigger['status'] {
  if (!enabled) return 'disabled';
  if (type === 'cron') return 'cron_scheduled';
  if (type === 'http') return 'http_on_deployment';
  return 'stored_not_scheduled';
}

function statusLabelFor(type: DeskTriggerType, enabled: boolean): string {
  if (!enabled) {
    if (type === 'cron') return 'Cron disabled';
    if (type === 'http') return 'HTTP disabled on this deployment';
    return 'Queue disabled, not consumed';
  }
  if (type === 'cron') return 'Cron scheduled on this deployment';
  if (type === 'http') return 'HTTP answers at /w/<name>/ on this deployment';
  return 'Queue stored, not consumed';
}

export function mapTriggerRow(row: {
  id?: string | null;
  worker_id?: string | null;
  trigger_type?: string | null;
  trigger_name?: string | null;
  schedule_or_resource?: string | null;
  status?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  enabled?: boolean | string | number | null;
  last_fired_at?: string | null;
  last_status_code?: number | string | null;
  last_error?: string | null;
}): StoredWorkerTrigger {
  const type = sanitizeTriggerType(row.trigger_type) || 'cron';
  const enabled = triggerEnabled(row.enabled);
  const schedule = String(row.schedule_or_resource || '');
  const next = type === 'cron' && enabled ? nextCronFire(schedule) : null;
  const statusCode = row.last_status_code == null || row.last_status_code === '' ? null : Number(row.last_status_code);
  return {
    id: String(row.id || ''),
    workerId: String(row.worker_id || ''),
    type,
    name: String(row.trigger_name || ''),
    scheduleOrResource: schedule,
    enabled,
    status: statusFor(type, enabled),
    statusLabel: statusLabelFor(type, enabled),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || row.created_at || ''),
    lastFiredAt: row.last_fired_at ? String(row.last_fired_at) : null,
    lastStatusCode: Number.isFinite(statusCode) ? statusCode : null,
    lastError: row.last_error ? String(row.last_error) : null,
    nextDueAt: next ? next.toISOString() : null,
  };
}

export function implicitHttpTrigger(workerId: string, workerName: string): StoredWorkerTrigger {
  return {
    id: '',
    workerId,
    type: 'http',
    name: 'http',
    scheduleOrResource: httpTriggerPath(workerName),
    enabled: true,
    status: 'http_on_deployment',
    statusLabel: statusLabelFor('http', true),
    createdAt: '',
    updatedAt: '',
    lastFiredAt: null,
    lastStatusCode: null,
    lastError: null,
    nextDueAt: null,
    implicit: true,
  };
}

export function triggerFallbackName(type: DeskTriggerType, scheduleOrResource: string): string {
  if (type === 'cron') return 'cron';
  if (type === 'http') return 'http';
  const slug = scheduleOrResource.replace(/[^A-Za-z0-9._-]/g, '-').replace(/^-+|-+$/g, '');
  return slug ? `queue-${slug}`.slice(0, 63) : 'queue';
}

export function cronPresetLabel(expression: string): string {
  const match = CRON_PRESETS.find((item) => item.expression === expression);
  return match ? match.label : expression;
}

export { isBindingUuid };
