export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import {

  listCloudDeskOwnerIds,
  refuseUnlessCloudOperator,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

export interface FirewallRule {
  id: string;
  type: 'IP_CIDR' | 'COUNTRY' | 'ASN';
  value: string;
  action: 'Block' | 'Managed Challenge' | 'JS Challenge' | 'Allow';
  hits24h: number;
  description: string;
  enabled: boolean;
}

export interface AttackLog {
  id: string;
  timestamp: string;
  targetDomain: string;
  vector: string;
  peakRate: string;
  scrubbingCenter: string;
  layer: string;
  status: string;
  mitigationMethod: string;
  packetsDropped: string;
}

function mapRule(row: {
  id: string;
  rule_type: FirewallRule['type'];
  expression: string;
  action: FirewallRule['action'];
  description: string | null;
  hits_count: number;
  enabled: boolean;
}): FirewallRule {
  return {
    id: row.id,
    type: row.rule_type,
    value: row.expression,
    action: row.action,
    hits24h: Number(row.hits_count) || 0,
    description: row.description || '',
    enabled: row.enabled,
  };
}

async function deskGet() {
  try {
    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    if (!user) return err('UNAUTHORIZED', 'Sign in to read firewall rules', { status: 401 });

    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    const [{ data: rules }, { data: attacks }] = await Promise.all([
      supabase.from('cloud_security_rules').select('*').in('tenant_id', ownerIds).order('created_at', { ascending: false }),
      supabase.from('cloud_attack_events').select('*').in('tenant_id', ownerIds).order('timestamp', { ascending: false }).limit(50),
    ]);
    const firewallRules = (rules || []).map(mapRule);
    return ok({
      telemetry: {
        rules: firewallRules.length,
        enabledRules: firewallRules.filter((rule) => rule.enabled).length,
        recordedEvents: (attacks || []).length,
      },
      attackLogs: attacks || [],
      firewallRules,
      user: { id: user.id, email: user.email },
    });
  } catch {
    return err('INTERNAL_ERROR', 'Firewall rules could not be read.', { status: 500 });
  }
}

async function deskPost(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, rule, enabled, options, intent } = body;

    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    if (!user) return err('UNAUTHORIZED', 'Sign in to change a firewall rule.', { status: 401 });
    const actorId = user.id;
    const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
    if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
    const tenantId = created.ownerId;

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, intent?.actionVerb || action, { category: 'waf' });
    if (blocked) return blocked;

    if (intent) {
      return err('BAD_REQUEST', 'Submit security actions on this endpoint. Actor identity is taken from the signed-in session.', { status: 400 });
    }

    if (action === 'toggle_under_attack') {
      const { data: existing } = await supabase
        .from('cloud_security_rules')
        .select('id, enabled')
        .eq('tenant_id', tenantId)
        .eq('expression', 'under_attack')
        .maybeSingle();
      const targetState = typeof enabled === 'boolean' ? enabled : !(existing?.enabled);

      const actionIntent: ActionIntent = {
        intentId: crypto.randomUUID(),
        actor: {
          id: actorId,
          type: 'user',
          tenantId,
          roles: ['tenant_admin'],
        },
        targetService: 'network',
        actionVerb: 'toggle_under_attack',
        resourceUri: `security://firewall/under_attack`,
        parameters: { enabled: targetState },
        idempotencyKey: `sec_attack_${Date.now()}`,
        createdAt: new Date().toISOString(),
      };

      const gatewayResult = await processActionIntent(actionIntent, options);
      if (gatewayResult.status === 'executed' && user) {
        if (existing?.id) {
          await supabase.from('cloud_security_rules').update({ enabled: targetState, updated_at: new Date().toISOString() }).eq('id', existing.id);
        } else if (targetState) {
          await supabase.from('cloud_security_rules').insert({
            tenant_id: tenantId,
            rule_type: 'RATE_LIMIT',
            target_domain: '*',
            action: 'Block',
            expression: 'under_attack',
            description: 'Under attack mode',
            enabled: true,
          });
        }
        return ok({ underAttackMode: targetState, gateway: gatewayResult });
      }

      return ok(gatewayResult, { status: 202 });
    }

    if (action === 'add_rule') {
      const { type, value, action: ruleAction = 'Block', description = 'Manual rule' } = rule || {};
      if (!type || !value) {
        return err('BAD_REQUEST', 'Rule type and value are required.', { status: 400 });
      }

      const actionIntent: ActionIntent = {
        intentId: crypto.randomUUID(),
        actor: {
          id: actorId,
          type: 'user',
          tenantId,
          roles: ['tenant_admin'],
        },
        targetService: 'network',
        actionVerb: 'add_firewall_rule',
        resourceUri: `security://firewall/rules/${encodeURIComponent(value)}`,
        parameters: { type, value, action: ruleAction, description },
        idempotencyKey: `sec_rule_${Date.now()}_${encodeURIComponent(value)}`,
        createdAt: new Date().toISOString(),
      };

      const gatewayResult = await processActionIntent(actionIntent, options);
      if (gatewayResult.status === 'executed') {
        if (!user) return err('UNAUTHORIZED', 'Sign in to save a firewall rule', { status: 401 });
        const allowedTypes = ['IP_CIDR', 'COUNTRY', 'ASN', 'WAF_OWASP', 'RATE_LIMIT', 'BOT_MANAGEMENT'];
        const ruleType = allowedTypes.includes(type) ? type : 'IP_CIDR';
        const { data: inserted, error: insertError } = await supabase.from('cloud_security_rules').insert({
          tenant_id: tenantId,
          rule_type: ruleType,
          target_domain: '*',
          action: ruleAction,
          expression: value,
          description,
          enabled: true,
        }).select('*').single();
        if (insertError) return err('PERSIST_FAILED', 'The firewall rule was not saved', { status: 503 });
        return ok({ rule: mapRule(inserted), gateway: gatewayResult });
      }

      return ok(gatewayResult, { status: 202 });
    }

    if (action === 'toggle_rule') {
      const { id } = body;
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const { data: target } = await supabase.from('cloud_security_rules').select('id, enabled, tenant_id').eq('id', id).in('tenant_id', ownerIds).maybeSingle();
      if (!target) {
        return err('NOT_FOUND', 'Rule not found', { status: 404 });
      }
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(target.tenant_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });

      const actionIntent: ActionIntent = {
        intentId: crypto.randomUUID(),
        actor: {
          id: actorId,
          type: 'user',
          tenantId,
          roles: ['tenant_admin'],
        },
        targetService: 'network',
        actionVerb: 'toggle_firewall_rule',
        resourceUri: `security://firewall/rules/${id}`,
        parameters: { id, nextEnabled: !target.enabled },
        idempotencyKey: `sec_toggle_${Date.now()}_${id}`,
        createdAt: new Date().toISOString(),
      };

      const gatewayResult = await processActionIntent(actionIntent, options);
      if (gatewayResult.status === 'executed') {
        const nextEnabled = !target.enabled;
        await supabase.from('cloud_security_rules').update({ enabled: nextEnabled, updated_at: new Date().toISOString() }).eq('id', id).eq('tenant_id', String(target.tenant_id || user.id));
        return ok({ enabled: nextEnabled, gateway: gatewayResult });
      }

      return ok(gatewayResult, { status: 202 });
    }

    if (action === 'delete_rule') {
      const { id } = body;
      if (!id) {
        return err('BAD_REQUEST', 'Rule ID is required', { status: 400 });
      }

      const actionIntent: ActionIntent = {
        intentId: crypto.randomUUID(),
        actor: {
          id: actorId,
          type: 'user',
          tenantId,
          roles: ['tenant_admin'],
        },
        targetService: 'network',
        actionVerb: 'delete_firewall_rule',
        resourceUri: `security://firewall/rules/${id}`,
        parameters: { id },
        idempotencyKey: `sec_del_${Date.now()}_${id}`,
        createdAt: new Date().toISOString(),
      };

      const gatewayResult = await processActionIntent(actionIntent, options);
      if (gatewayResult.status === 'executed') {
        const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
        const { data: owned } = await supabase.from('cloud_security_rules').select('id, tenant_id').eq('id', id).in('tenant_id', ownerIds).maybeSingle();
        if (!owned) return err('NOT_FOUND', 'Firewall rule not found.', { status: 404 });
        const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(owned.tenant_id || user.id));
        if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
        await supabase.from('cloud_security_rules').delete().eq('id', id).eq('tenant_id', String(owned.tenant_id || user.id));
        return ok({ message: `Rule ${id} deleted.`, gateway: gatewayResult });
      }

      return ok(gatewayResult, { status: 202 });
    }

    return err('BAD_REQUEST', `Unsupported action: ${action}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The firewall rule was not saved.', { status: 500 });
  }
}

async function deskDelete(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return err('BAD_REQUEST', 'Rule ID is required', { status: 400 });
    }

    const supabase = createServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete a firewall rule.', { status: 401 });
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    const { data: owned } = await supabase
      .from('cloud_security_rules')
      .select('id, tenant_id')
      .eq('id', id)
      .in('tenant_id', ownerIds)
      .maybeSingle();
    if (!owned) return err('NOT_FOUND', 'Firewall rule not found.', { status: 404 });
    const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(owned.tenant_id || user.id));
    if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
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
      targetService: 'network',
      actionVerb: 'delete_firewall_rule',
      resourceUri: `security://firewall/rules/${id}`,
      parameters: { id },
      idempotencyKey: `sec_del_${Date.now()}_${id}`,
      createdAt: new Date().toISOString(),
    };

    const gatewayResult = await processActionIntent(actionIntent);
    if (gatewayResult.status === 'executed') {
      await supabase.from('cloud_security_rules').delete().eq('id', id).eq('tenant_id', String(owned.tenant_id || user.id));
      return ok({ message: `Rule ${id} deleted.`, gateway: gatewayResult });
    }

    return ok(gatewayResult, { status: 202 });
  } catch {
    return err('INTERNAL_ERROR', 'The firewall rule was not deleted.', { status: 500 });
  }
}

const handlers = withDeskEvents('desk.security-center', withDeskEvents('desk.waf', { GET: deskGet, POST: deskPost, DELETE: deskDelete }));
export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
