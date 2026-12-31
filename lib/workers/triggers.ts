/** Stored worker cron/queue triggers. Cron fires on this control plane; queue consumers stay later. */

import { isBindingUuid } from '@/lib/workers/bindings';

export const DESK_TRIGGER_TYPES = ['cron', 'queue'] as const;
export type DeskTriggerType = (typeof DESK_TRIGGER_TYPES)[number];

const TRIGGER_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/;
const CRON_FIELD_RE = /^[A-Za-z0-9*,/\-]+$/;

export type StoredWorkerTrigger = {
  id: string;
  workerId: string;
  type: DeskTriggerType;
  name: string;
  scheduleOrResource: string;
  status: 'stored_not_scheduled' | 'cron_scheduled';
  statusLabel: string;
  createdAt: string;
};

export function triggerScheduleCopy() {
  return {
    scheduled: true,
    runner: true,
    status: 'cron_scheduled' as const,
    detail:
      'Cron triggers fire /w/<name>/ on this control plane when the expression matches. Queue consumers are still later. This is not a global isolate fleet.',
  };
}

export function sanitizeTriggerType(raw: unknown): DeskTriggerType | null {
  const value = String(raw || '')
    .trim()
    .toLowerCase();
  if (value === 'cron' || value === 'schedule') return 'cron';
  if (value === 'queue') return 'queue';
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

export function mapTriggerRow(row: {
  id?: string | null;
  worker_id?: string | null;
  trigger_type?: string | null;
  trigger_name?: string | null;
  schedule_or_resource?: string | null;
  status?: string | null;
  created_at?: string | null;
}): StoredWorkerTrigger {
  const type = sanitizeTriggerType(row.trigger_type) || 'cron';
  return {
    id: String(row.id || ''),
    workerId: String(row.worker_id || ''),
    type,
    name: String(row.trigger_name || ''),
    scheduleOrResource: String(row.schedule_or_resource || ''),
    status: type === 'cron' ? 'cron_scheduled' : 'stored_not_scheduled',
    statusLabel: type === 'cron' ? 'Cron scheduled on this deployment' : 'Queue stored, not consumed',
    createdAt: String(row.created_at || ''),
  };
}

export function triggerFallbackName(type: DeskTriggerType, scheduleOrResource: string): string {
  if (type === 'cron') return 'cron';
  const slug = scheduleOrResource.replace(/[^A-Za-z0-9._-]/g, '-').replace(/^-+|-+$/g, '');
  return slug ? `queue-${slug}`.slice(0, 63) : 'queue';
}

export { isBindingUuid };
