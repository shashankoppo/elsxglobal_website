export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import { gitea, GiteaRepo, GiteaOrg } from '@/lib/saas/gitea';

let fallbackRepos: GiteaRepo[] = [];
let fallbackOrgs: GiteaOrg[] = [];

export async function GET(req: NextRequest) {
  try {
    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    const userId = user?.id || 'vault-enterprise';

    let repos: GiteaRepo[] = [];
    const orgs = fallbackOrgs;

    try {
      const liveRepos = await gitea.listUserRepos(userId);
      repos = liveRepos || [];
    } catch {
      repos = [];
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
  } catch (caughtErr: unknown) {
    const errorMsg = caughtErr instanceof Error ? caughtErr.message : 'Unknown error';
    return err('INTERNAL_ERROR', errorMsg, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action = 'create_repo', name, orgName, isPrivate = true, description, options = {}, intent } = body;

    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    const actorId = user?.id || 'vault-enterprise';
    const tenantId = (user?.app_metadata?.tenant_id as string) || 'ten_portal_default';

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, intent?.actionVerb || action);
    if (blocked) return blocked;

    if (intent) {
      const result = await processActionIntent(intent as ActionIntent, options);
      return ok(result);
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
        let createdOrg: GiteaOrg;
        try {
          createdOrg = await gitea.createOrg(actorId, targetOrg);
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
      let createdRepo: GiteaRepo;
      try {
        createdRepo = await gitea.createRepo(actorId, repoName, isPrivate, description);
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
  } catch (caughtErr: unknown) {
    const errorMsg = caughtErr instanceof Error ? caughtErr.message : 'Unknown error';
    return err('INTERNAL_ERROR', errorMsg, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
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
    const actorId = user?.id || 'vault-enterprise';
    const tenantId = (user?.app_metadata?.tenant_id as string) || 'ten_portal_default';

    // Risk Tier 3 for repository destruction
    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: {
        id: actorId,
        type: 'user',
        tenantId,
        roles: ['tenant_admin'],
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

    if (gatewayResult.status === 'executed') {
      fallbackRepos = fallbackRepos.filter(r => String(r.id) !== String(repoId) && r.name !== repoId);

      return ok({
        message: `Repository ${repoId} deleted.`,
        gateway: gatewayResult,
      });
    }

    return ok(gatewayResult, { status: 202 });
  } catch (caughtErr: unknown) {
    const errorMsg = caughtErr instanceof Error ? caughtErr.message : 'Unknown error';
    return err('INTERNAL_ERROR', errorMsg, { status: 500 });
  }
}
