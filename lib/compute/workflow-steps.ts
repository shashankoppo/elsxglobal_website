/**
 * Bounded in-process workflow steps for this deployment.
 * There is no isolate orchestrator. Steps run sequentially against
 * durable-object state on the signed-in account.
 */

export const WORKFLOW_MAX_STEPS = 20;
export const WORKFLOW_MAX_SLEEP_MS = 50;
export const WORKFLOW_MAX_TOTAL_SLEEP_MS = 200;

export type WorkflowOp = 'echo' | 'do.put' | 'do.get' | 'do.delete' | 'sleep';

export type WorkflowStep = {
  op: WorkflowOp;
  text?: string;
  className?: string;
  key?: string;
  value?: string;
  ms?: number;
};

export type WorkflowParseResult =
  | { ok: true; steps: WorkflowStep[] }
  | { ok: false; error: string };

const OPS = new Set<string>(['echo', 'do.put', 'do.get', 'do.delete', 'sleep']);

function clip(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function asOp(raw: unknown): WorkflowOp | null {
  const op = clip(raw, 20).toLowerCase();
  return OPS.has(op) ? (op as WorkflowOp) : null;
}

function fromJsonStep(item: unknown, index: number): WorkflowStep | { error: string } {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return { error: `Step ${index + 1} must be an object.` };
  }
  const row = item as Record<string, unknown>;
  const op = asOp(row.op || row.action);
  if (!op) return { error: `Step ${index + 1} uses an unknown action.` };
  if (op === 'echo') {
    const text = clip(row.text || row.value, 500);
    if (!text) return { error: `Step ${index + 1} echo needs text.` };
    return { op, text };
  }
  if (op === 'sleep') {
    const ms = Number(row.ms ?? row.value ?? 0);
    if (!Number.isFinite(ms) || ms < 0) return { error: `Step ${index + 1} sleep needs a non-negative number.` };
    return { op, ms: Math.min(WORKFLOW_MAX_SLEEP_MS, Math.floor(ms)) };
  }
  const className = clip(row.class || row.className || row.name, 63).toLowerCase();
  const key = clip(row.key, 80);
  if (!className || !key) return { error: `Step ${index + 1} needs a class name and key.` };
  if (op === 'do.put') {
    return { op, className, key, value: clip(row.value, 4000) };
  }
  return { op, className, key };
}

function parseJsonDefinition(raw: string): WorkflowParseResult | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[')) return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) return { ok: false, error: 'JSON definitions must be a step array.' };
    if (parsed.length === 0) return { ok: false, error: 'Add at least one step.' };
    if (parsed.length > WORKFLOW_MAX_STEPS) {
      return { ok: false, error: `A workflow may have at most ${WORKFLOW_MAX_STEPS} steps.` };
    }
    const steps: WorkflowStep[] = [];
    for (let i = 0; i < parsed.length; i += 1) {
      const step = fromJsonStep(parsed[i], i);
      if ('error' in step) return { ok: false, error: step.error };
      steps.push(step);
    }
    return { ok: true, steps };
  } catch {
    return { ok: false, error: 'The JSON definition could not be read.' };
  }
}

function parseLine(line: string, index: number): WorkflowStep | { error: string } | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  const space = trimmed.indexOf(' ');
  const opToken = (space === -1 ? trimmed : trimmed.slice(0, space)).toLowerCase();
  const rest = space === -1 ? '' : trimmed.slice(space + 1).trim();
  const op = asOp(opToken);
  if (!op) return { error: `Line ${index + 1} uses an unknown action. Use echo, do.put, do.get, do.delete, or sleep.` };
  if (op === 'echo') {
    if (!rest) return { error: `Line ${index + 1} echo needs text.` };
    return { op, text: rest.slice(0, 500) };
  }
  if (op === 'sleep') {
    const ms = Number(rest || '0');
    if (!Number.isFinite(ms) || ms < 0) return { error: `Line ${index + 1} sleep needs a non-negative number.` };
    return { op, ms: Math.min(WORKFLOW_MAX_SLEEP_MS, Math.floor(ms)) };
  }
  const parts = rest.split(/\s+/).filter(Boolean);
  if (op === 'do.put') {
    if (parts.length < 3) return { error: `Line ${index + 1} do.put needs class, key, and value.` };
    const className = parts[0].toLowerCase().slice(0, 63);
    const key = parts[1].slice(0, 80);
    const value = rest.slice(rest.indexOf(parts[1]) + parts[1].length).trim().slice(0, 4000);
    return { op, className, key, value };
  }
  if (parts.length < 2) return { error: `Line ${index + 1} needs a class name and key.` };
  return { op, className: parts[0].toLowerCase().slice(0, 63), key: parts[1].slice(0, 80) };
}

export function parseWorkflowDefinition(raw: unknown): WorkflowParseResult {
  const text = String(raw ?? '').trim();
  if (!text) return { ok: false, error: 'Save a step list before running.' };
  const json = parseJsonDefinition(text);
  if (json) return json;

  const lines = text.split(/\r?\n/);
  const steps: WorkflowStep[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const step = parseLine(lines[i], i);
    if (!step) continue;
    if ('error' in step) {
      // Legacy `a -> b` labels are not executable steps.
      if (text.includes('->') && !/\b(echo|do\.put|do\.get|do\.delete|sleep)\b/i.test(text)) {
        return {
          ok: false,
          error: 'This definition is a label list. Replace it with echo, do.put, do.get, do.delete, or sleep steps.',
        };
      }
      return { ok: false, error: step.error };
    }
    steps.push(step);
    if (steps.length > WORKFLOW_MAX_STEPS) {
      return { ok: false, error: `A workflow may have at most ${WORKFLOW_MAX_STEPS} steps.` };
    }
  }
  if (!steps.length) {
    return {
      ok: false,
      error: 'Add at least one step: echo, do.put, do.get, do.delete, or sleep.',
    };
  }
  return { ok: true, steps };
}

export function describeStep(step: WorkflowStep): string {
  if (step.op === 'echo') return `echo ${step.text || ''}`;
  if (step.op === 'sleep') return `sleep ${step.ms ?? 0}`;
  if (step.op === 'do.put') return `do.put ${step.className} ${step.key}`;
  return `${step.op} ${step.className} ${step.key}`;
}
