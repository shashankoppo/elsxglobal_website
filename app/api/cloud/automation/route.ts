export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import { n8n, Workflow } from '@/lib/saas/n8n';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


let fallbackWorkflows: Workflow[] = [];

async function deskGet(req: NextRequest) {
  try {
    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    if (!user) return err('UNAUTHORIZED', 'Sign in to list workflows.', { status: 401 });
    const userId = user.id;

    let workflows: Workflow[] = [];

    try {
      const liveWorkflows = await n8n.listWorkflows(userId);
      workflows = liveWorkflows || [];
    } catch {
      return err('UPSTREAM_UNAVAILABLE', 'The automation server is unavailable.', { status: 503 });
    }

    return ok({
      workflows,
      stats: {
        total: workflows.length,
        active: workflows.filter(w => w.active).length,
        totalExecutions: workflows.reduce((acc, w) => acc + (w.executions || 0), 0),
      },
      user: user ? { id: user.id, email: user.email } : null,
    });
  } catch {
    return err('INTERNAL_ERROR', 'The automation request could not be completed.', { status: 500 });
  }
}

async function deskPost(req: NextRequest) {
  try {
    const body = await req.json();
    const { action = 'toggle', id, active, name, nodes, connections, options = {}, intent } = body;

    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    if (!user) return err('UNAUTHORIZED', 'Sign in to manage workflows.', { status: 401 });
    const actorId = user.id;
    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;

    const { actionNeedsPurchase, blockUnpaidCloudCreate } = await import('@/lib/billing/entitlement');
    if (actionNeedsPurchase(intent?.actionVerb || action) || action === 'toggle') {
      const blocked = await blockUnpaidCloudCreate(user, { anyCloud: true });
      if (blocked) return blocked;
    }

    if (intent) {
      return err('BAD_REQUEST', 'Submit automation actions on this endpoint. Actor identity is taken from the signed-in session.', { status: 400 });
    }

    if (action === 'create') {
      if (!name) {
        return err('BAD_REQUEST', 'Workflow name is required', { status: 400 });
      }

      const actionIntent: ActionIntent = {
        intentId: crypto.randomUUID(),
        actor: {
          id: actorId,
          type: 'user',
          tenantId,
          roles: ['tenant_admin'],
        },
        targetService: 'compute',
        actionVerb: 'create_workflow',
        resourceUri: `n8n://workflows/${encodeURIComponent(name)}`,
        parameters: { name, nodesCount: nodes?.length || 0 },
        idempotencyKey: `n8n_create_${Date.now()}_${name}`,
        createdAt: new Date().toISOString(),
      };

      const gatewayResult = await processActionIntent(actionIntent, options);
      if (gatewayResult.status === 'executed') {
        const createdOutput = (gatewayResult.executionOutput || {}) as { persisted?: boolean; workflow?: Workflow };
        let createdWf: Workflow;
        try {
          createdWf = createdOutput.persisted && createdOutput.workflow
            ? createdOutput.workflow
            : await n8n.createWorkflow(name, nodes || [], connections || {}, actorId);
        } catch {
          return err('UPSTREAM_UNAVAILABLE', 'The automation server did not create that workflow.', { status: 503 });
        }
        fallbackWorkflows.unshift(createdWf);

        return ok({
          status: 'executed',
          workflow: createdWf,
          gateway: gatewayResult,
        });
      }

      return ok(gatewayResult, { status: 202 });
    }

    // Default: activate / deactivate workflow
    const workflowId = id;
    if (!workflowId) {
      return err('BAD_REQUEST', 'Workflow ID is required', { status: 400 });
    }

    const shouldActivate = active !== undefined ? Boolean(active) : true;

    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: {
        id: actorId,
        type: 'user',
        tenantId,
        roles: ['tenant_admin'],
      },
      targetService: 'compute',
      actionVerb: shouldActivate ? 'activate' : 'deactivate',
      resourceUri: `n8n://workflows/${workflowId}`,
      parameters: { id: workflowId, active: shouldActivate },
      idempotencyKey: `n8n_act_${Date.now()}_${workflowId}`,
      createdAt: new Date().toISOString(),
    };

    const gatewayResult = await processActionIntent(actionIntent, options);
    const toggleOutput = (gatewayResult.executionOutput || {}) as { persisted?: boolean };

    if (gatewayResult.status === 'executed') {
      try {
        if (toggleOutput.persisted !== true) {
          if (shouldActivate) {
            await n8n.activateWorkflow(workflowId);
          } else {
            await n8n.deactivateWorkflow(workflowId);
          }
        }
      } catch {
        return err('UPSTREAM_UNAVAILABLE', 'The automation server did not change that workflow.', { status: 503 });
      }

      const found = fallbackWorkflows.find(w => w.id === workflowId);
      if (found) {
        found.active = shouldActivate;
      }

      return ok({
        status: 'executed',
        workflowId,
        active: shouldActivate,
        gateway: gatewayResult,
      });
    }

    return ok(gatewayResult, { status: 202 });
  } catch {
    return err('INTERNAL_ERROR', 'The automation request could not be completed.', { status: 500 });
  }
}

async function deskDelete(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = searchParams.get('id') || body.id;
    const options = body.options || {};

    if (!id) {
      return err('BAD_REQUEST', 'Workflow ID is required', { status: 400 });
    }

    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete a workflow.', { status: 401 });
    let owned: Workflow[] = [];
    try {
      owned = await n8n.listWorkflows(user.id);
    } catch {
      return err('UPSTREAM_UNAVAILABLE', 'The automation server is unavailable.', { status: 503 });
    }
    const ownsWorkflow = (owned || []).some((w) => String(w.id) === String(id));
    if (!ownsWorkflow) return ok({ status: 'executed', message: 'Workflow already deleted.' });
    const { blockUnpaidCloudCreate } = await import('@/lib/billing/entitlement');
    const unpaidDelete = await blockUnpaidCloudCreate(user, { anyCloud: true });
    if (unpaidDelete) return unpaidDelete;
    const actorId = user.id;
    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;

    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: {
        id: actorId,
        type: 'user',
        tenantId,
        roles: ['developer'],
      },
      targetService: 'compute',
      actionVerb: 'delete',
      resourceUri: `n8n://workflows/${id}`,
      parameters: { workflowId: id },
      idempotencyKey: `n8n_del_${Date.now()}_${id}`,
      createdAt: new Date().toISOString(),
    };

    const execOptions = {
      ...options,
      tenantPolicyOverrides: [
        ...(options.tenantPolicyOverrides || []),
        { tenantId, enforceTier: 2 as const },
      ],
    };

    const gatewayResult = await processActionIntent(actionIntent, execOptions);

    const deleteOutput = (gatewayResult.executionOutput || {}) as { persisted?: boolean };

    if (gatewayResult.status === 'executed') {
      try {
        if (deleteOutput.persisted !== true) {
          await n8n.deleteWorkflow(id);
        }
      } catch {
        return err('UPSTREAM_UNAVAILABLE', 'The automation server did not delete that workflow.', { status: 503 });
      }

      fallbackWorkflows = fallbackWorkflows.filter(w => w.id !== id);

      return ok({
        message: `Workflow ${id} deleted.`,
        gateway: gatewayResult,
      });
    }

    return ok(gatewayResult, { status: 202 });
  } catch {
    return err('INTERNAL_ERROR', 'The automation request could not be completed.', { status: 500 });
  }
}

const handlers = withDeskEvents('desk.workflows', { GET: deskGet, POST: deskPost, DELETE: deskDelete });
export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
