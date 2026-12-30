'use client';

import Link from 'next/link';
import { leavesForService, type CatalogLeaf } from '@/lib/portal/catalog-leaves';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import {
  WORKFLOW_STEPS,
  workflowForDesk,
  workflowStepForLeaf,
  type WorkflowStepId,
} from '@/lib/portal/desks/hyperscaler-workflows';

const OVERVIEW_STEPS: WorkflowStepId[] = ['list', 'create', 'manage', 'delete'];

function firstLeaf(leaves: CatalogLeaf[], ids: string[]): CatalogLeaf | undefined {
  for (const id of ids) {
    const match = leaves.find((leaf) => leaf.id === id);
    if (match) return match;
  }
  return undefined;
}

function firstAction(leaves: CatalogLeaf[], actions: string[]): CatalogLeaf | undefined {
  return leaves.find((leaf) => leaf.id !== 'overview' && actions.includes(leaf.action));
}

export function workflowHrefForStep(deskId: string, stepId: WorkflowStepId): string | null {
  const service = catalogServiceById(deskId);
  if (!service) return null;
  const leaves = leavesForService(service);
  const overview = leaves.find((leaf) => leaf.id === 'overview');
  if (OVERVIEW_STEPS.includes(stepId)) return overview?.href || service.href;

  const step = WORKFLOW_STEPS.find((item) => item.id === stepId);
  const hinted = firstLeaf(leaves, step?.leafHints || []);
  if (hinted && hinted.id !== 'overview') return hinted.href;

  if (stepId === 'settings') return firstLeaf(leaves, ['settings'])?.href || null;
  if (stepId === 'history') return firstLeaf(leaves, ['logs', 'events', 'sends'])?.href || firstAction(leaves, ['logs'])?.href || null;
  if (stepId === 'monitor') {
    return (
      firstLeaf(leaves, ['metrics', 'logs', 'events', 'analytics', 'alerts', 'query', 'health', 'connectors'])?.href ||
      firstAction(leaves, ['metrics', 'logs', 'health_check'])?.href ||
      null
    );
  }
  if (stepId === 'configure') {
    return (
      firstAction(leaves, ['bind', 'rule', 'put_state', 'query', 'attach_hostname'])?.href ||
      leaves.find((leaf) => leaf.id !== 'overview' && leaf.id !== 'settings')?.href ||
      null
    );
  }
  if (stepId === 'deploy') {
    return (
      firstLeaf(leaves, ['deployments', 'triggers', 'purge', 'health', 'sessions', 'instances', 'workloads', 'connectors', 'consumers'])?.href ||
      firstAction(leaves, ['deploy', 'trigger', 'purge', 'health_check', 'run'])?.href ||
      null
    );
  }
  return hinted?.href || null;
}

export function DeskWorkflow({ deskId, leaf }: { deskId: string; leaf?: string }) {
  const map = workflowForDesk(deskId);
  const active = workflowStepForLeaf(leaf);
  return (
    <div className="space-y-2 rounded border border-hairline p-3">
      <p className="text-xs text-text-muted-v4">
        Journey aligned to {map.sources.join(' · ')}. Each available step opens the matching desk page on this portal.
      </p>
      <ol className="flex flex-wrap gap-1">
        {WORKFLOW_STEPS.map((step, index) => {
          const href = workflowHrefForStep(deskId, step.id);
          const current = step.id === active;
          const className = `rounded border px-2 py-1 text-[11px] ${
            current ? 'border-text-primary-v4 text-text-primary-v4' : 'border-hairline text-text-muted-v4'
          }`;
          return (
            <li key={step.id}>
              {href ? (
                <Link href={href} className={`${className} inline-block`} aria-current={current ? 'step' : undefined}>
                  {index + 1}. {step.label}
                </Link>
              ) : (
                <span className={`${className} inline-block opacity-60`} title="No matching leaf on this desk">
                  {index + 1}. {step.label} · Unavailable
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-text-muted-v4">{map.ourFlow.join(' → ')}</p>
    </div>
  );
}
