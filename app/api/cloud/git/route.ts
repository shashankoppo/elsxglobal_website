export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import { gitea, GiteaRepo, GiteaOrg } from '@/lib/saas/gitea';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


let fallbackRepos: GiteaRepo[] = [];
let fallbackOrgs: GiteaOrg[] = [];

async function deskGet(req: NextRequest) {
  try {
    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    if (!user) return err('UNAUTHORIZED', 'Sign in to list repositories.', { status: 401 });
    const userId = user.id;

    let repos: GiteaRepo[] = [];
    const orgs = fallbackOrgs;

    try {
      const liveRepos = await gitea.listUserRepos(userId);
      repos = liveRepos || [];
    } catch {
      return err('UPSTREAM_UNAVAILABLE', 'The git server is unavailable.', { status: 503 });
    }

    return ok({
      repos,
      orgs,
      stats: {
        totalRepos: repos.length,
        privateRepos: repos.filter(r => r.private).length,
        totalOrgs: orgs.length,
      },
      user: user ? { id: user.id, email: user.email } : null,
    });
  } catch {
    return err('INTERNAL_ERROR', 'Repositories could not be listed.', { status: 500 });
  }
}

async function deskPost(req: NextRequest) {
  try {
    const body = await req.json();
    const { action = 'create_repo', name, orgName, isPrivate = true, description, options = {}, intent } = body;

    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    if (!user) return err('UNAUTHORIZED', 'Sign in to manage repositories.', { status: 401 });
    const actorId = user.id;
    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, intent?.actionVerb || action, { category: 'pages' });
    if (blocked) return blocked;

    if (intent) {
      return err('BAD_REQUEST', 'Submit git actions on this endpoint. Actor identity is taken from the signed-in session.', { status: 400 });
    }

    if (action === 'create_org') {
      const targetOrg = orgName || name;
      if (!targetOrg) {
        return err('BAD_REQUEST', 'Organization name is required', { status: 400 });
      }

      const actionIntent: ActionIntent = {
        intentId: crypto.randomUUID(),
        actor: {
          id: actorId,
          type: 'user',
          tenantId,
          roles: ['tenant_admin'],
        },
        targetService: 'storage',
        actionVerb: 'create_organization',
        resourceUri: `git://gitea/orgs/${encodeURIComponent(targetOrg)}`,
        parameters: { orgName: targetOrg },
        idempotencyKey: `git_org_${Date.now()}_${targetOrg}`,
        createdAt: new Date().toISOString(),
      };

      const gatewayResult = await processActionIntent(actionIntent, options);
      if (gatewayResult.status === 'executed') {
        const createdOutput = (gatewayResult.executionOutput || {}) as { persisted?: boolean; org?: GiteaOrg };
        let createdOrg: GiteaOrg;
        try {
          createdOrg = createdOutput.persisted && createdOutput.org
            ? createdOutput.org
            : await gitea.createOrg(actorId, targetOrg);
        } catch {
          return err('UPSTREAM_UNAVAILABLE', 'The git server did not create that organization.', { status: 503 });
        }
        fallbackOrgs.push(createdOrg);

        return ok({
          status: 'executed',
          org: createdOrg,
          gateway: gatewayResult,
        });
      }

      return ok(gatewayResult, { status: 202 });
    }

    // Default: create repo
    const repoName = name;
    if (!repoName) {
      return err('BAD_REQUEST', 'Repository name is required', { status: 400 });
    }

    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: {
        id: actorId,
        type: 'user',
        tenantId,
        roles: ['tenant_admin'],
      },
      targetService: 'storage',
      actionVerb: 'create_repository',
      resourceUri: `git://gitea/repos/${actorId}/${encodeURIComponent(repoName)}`,
      parameters: { name: repoName, private: isPrivate, description },
      idempotencyKey: `git_repo_${Date.now()}_${repoName}`,
      createdAt: new Date().toISOString(),
    };

    const gatewayResult = await processActionIntent(actionIntent, options);
    if (gatewayResult.status === 'executed') {
      const createdOutput = (gatewayResult.executionOutput || {}) as { persisted?: boolean; repo?: GiteaRepo };
      let createdRepo: GiteaRepo;
      try {
        createdRepo = createdOutput.persisted && createdOutput.repo
          ? createdOutput.repo
          : await gitea.createRepo(actorId, repoName, isPrivate, description);
      } catch {
        return err('UPSTREAM_UNAVAILABLE', 'The git server did not create that repository.', { status: 503 });
      }

      fallbackRepos.unshift(createdRepo);

      return ok({
        status: 'executed',
        repo: createdRepo,
        gateway: gatewayResult,
      });
    }

    return ok(gatewayResult, { status: 202 });
  } catch {
    return err('INTERNAL_ERROR', 'The git request could not be completed.', { status: 500 });
  }
}

async function deskDelete(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const repoId = searchParams.get('id') || searchParams.get('repo') || body.id || body.repo;
    const options = body.options || {};

    if (!repoId) {
      return err('BAD_REQUEST', 'Repository ID or name is required', { status: 400 });
    }

    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete a repository.', { status: 401 });
    let owned: GiteaRepo[] = [];
    try {
      owned = await gitea.listUserRepos(user.id);
    } catch {
      return err('UPSTREAM_UNAVAILABLE', 'The git server is unavailable.', { status: 503 });
    }
    const match = (owned || []).find((r) => String(r.id) === String(repoId) || r.name === repoId);
    if (!match) return ok({ status: 'executed', message: 'Repository already deleted.' });
    const { blockUnpaidCloudCreate } = await import('@/lib/billing/entitlement');
    const unpaidDelete = await blockUnpaidCloudCreate(user, { category: 'pages' });
    if (unpaidDelete) return unpaidDelete;
    const actorId = user.id;
    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;

    // Risk Tier 3 for repository destruction
    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: {
        id: actorId,
        type: 'user',
        tenantId,
        roles: ['developer'],
      },
      targetService: 'storage',
      actionVerb: 'delete',
      resourceUri: `git://gitea/repos/${repoId}`,
      parameters: { repo: repoId },
      idempotencyKey: `git_del_${Date.now()}_${repoId}`,
      createdAt: new Date().toISOString(),
    };

    const execOptions = {
      ...options,
      tenantPolicyOverrides: [
        ...(options.tenantPolicyOverrides || []),
        { tenantId, enforceTier: 3 as const },
      ],
    };

    const gatewayResult = await processActionIntent(actionIntent, execOptions);
    const deleteOutput = (gatewayResult.executionOutput || {}) as { persisted?: boolean };

    if (gatewayResult.status === 'executed') {
      try {
        const owner = String(match.full_name || '').split('/')[0] || user.id;
        if (deleteOutput.persisted !== true) {
          await gitea.deleteRepo(owner, match.name);
        }
      } catch {
        return err('UPSTREAM_UNAVAILABLE', 'The git server did not delete that repository.', { status: 503 });
      }
      fallbackRepos = fallbackRepos.filter(r => String(r.id) !== String(repoId) && r.name !== repoId);

      return ok({
        message: `Repository ${repoId} deleted.`,
        gateway: gatewayResult,
      });
    }

    return ok(gatewayResult, { status: 202 });
  } catch {
    return err('INTERNAL_ERROR', 'The git request could not be completed.', { status: 500 });
  }
}

const handlers = withDeskEvents('desk.workers', withDeskEvents('desk.pages', { GET: deskGet, POST: deskPost, DELETE: deskDelete }));
export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
