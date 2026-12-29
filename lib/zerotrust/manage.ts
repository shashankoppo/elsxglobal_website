import crypto from 'crypto';
import { hashSecret, logEvent, newSecret, one, sql } from '@/lib/zerotrust/db';
import {
  cleanDomains,
  cleanEmails,
  cleanHttpUrl,
  cleanIds,
  cleanOrigin,
  evaluateAccess,
  list,
  parseGatewayMatch,
  parseRules,
  policyProblem,
  type Decision,
} from '@/lib/zerotrust/policy';
import { appContext, loadApp, loadSettings } from '@/lib/zerotrust/store';

export class ZtError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const LIMITS = { zt_apps: 50, zt_policies: 100, zt_groups: 100, zt_service_tokens: 50, zt_gateway_rules: 100 } as const;
type Table = keyof typeof LIMITS;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(v: unknown, max = 80): string {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}
function name(v: unknown): string {
  const n = text(v);
  if (n.length < 2) throw new ZtError('Enter a name of at least 2 characters.');
  return n;
}
function int(v: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && v !== '' && v !== null && v !== undefined ? Math.min(max, Math.max(min, n)) : fallback;
}
function id(v: unknown): string {
  const s = String(v || '');
  if (!UUID_RE.test(s)) throw new ZtError('Record not found.', 404);
  return s;
}
function pick<T extends string>(v: unknown, options: readonly T[], fallback: T): T {
  return options.includes(v as T) ? (v as T) : fallback;
}

/** A silently dropped entry would widen access, so invalid entries are refused. */
function rejectDropped(input: unknown, parsed: object, keys: string[]) {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  for (const key of keys) {
    const kept = (parsed as Record<string, unknown>)[key] as string[];
    const given = list(raw[key]);
    if (given.length > kept.length) {
      const bad = given.find((v) => !kept.includes(v.toLowerCase().replace(/^@/, '')) && !kept.includes(v.toUpperCase()) && !kept.includes(v));
      throw new ZtError(`Check this entry: ${(bad || given[0]).slice(0, 80)}`);
    }
  }
}

async function ownedIds(table: Table, owner: string, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await sql<{ id: string }>(`SELECT id FROM public.${table} WHERE user_id = $1 AND id = ANY($2::uuid[])`, [owner, ids]);
  const found = new Set(rows.map((r) => r.id));
  return ids.filter((x) => found.has(x));
}

async function save(table: Table, owner: string, recordId: unknown, fields: Record<string, unknown>): Promise<string> {
  const keys = Object.keys(fields);
  const values = keys.map((k) => {
    const v = fields[k];
    return v !== null && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : v;
  });
  if (recordId) {
    const sets = keys.map((k, i) => `${k} = $${i + 3}`).join(', ');
    const row = await one<{ id: string }>(`UPDATE public.${table} SET ${sets} WHERE id = $1 AND user_id = $2 RETURNING id`, [id(recordId), owner, ...values]);
    if (!row) throw new ZtError('Record not found.', 404);
    return row.id;
  }
  const count = await one<{ n: number }>(`SELECT count(*)::int AS n FROM public.${table} WHERE user_id = $1`, [owner]);
  if ((count?.n || 0) >= LIMITS[table]) throw new ZtError(`This account has reached the limit of ${LIMITS[table]}.`, 409);
  const params = keys.map((_, i) => `$${i + 2}`).join(', ');
  const row = await one<{ id: string }>(`INSERT INTO public.${table} (user_id, ${keys.join(', ')}) VALUES ($1, ${params}) RETURNING id`, [owner, ...values]);
  return row!.id;
}

const DELETE_TABLES: Record<string, Table> = {
  app: 'zt_apps',
  policy: 'zt_policies',
  group: 'zt_groups',
  token: 'zt_service_tokens',
  rule: 'zt_gateway_rules',
};

export async function manageZeroTrust(owner: string, actor: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const action = String(body.action || '');
  const audit = (detail: string, appId?: string) => logEvent({ userId: owner, appId, kind: 'config', outcome: 'info', actor, detail });

  switch (action) {
    case 'save_app': {
      const kind = pick(body.kind, ['web', 'api', 'ssh', 'tcp'] as const, 'web');
      const web = kind === 'web' || kind === 'api';
      const publicUrl = web ? cleanHttpUrl(body.publicUrl) : '';
      if (web && !publicUrl) throw new ZtError('Enter the public URL people open, such as https://app.example.com.');
      const originUrl = cleanOrigin(body.originUrl);
      if (!originUrl) throw new ZtError('Enter the origin, such as http://127.0.0.1:3000 or tcp://127.0.0.1:22.');
      if (web && originUrl.startsWith('tcp://')) throw new ZtError('Web and API apps need an http or https origin.');
      const prefix = text(body.pathPrefix, 200) || '/';
      if (!prefix.startsWith('/')) throw new ZtError('The protected path must start with /.');
      const settings = await loadSettings(owner);
      const policyIds = await ownedIds('zt_policies', owner, cleanIds(body.policyIds));
      const appName = name(body.name);
      const appId = await save('zt_apps', owner, body.id, {
        name: appName,
        kind,
        public_url: publicUrl || '',
        origin_url: originUrl,
        path_prefix: prefix,
        policy_ids: policyIds,
        session_minutes: int(body.sessionMinutes, 5, 43200, settings.sessionMinutes),
        enabled: body.enabled !== false,
        launcher: body.launcher !== false,
        updated_at: new Date(),
      });
      await audit(`Saved application ${appName}`, appId);
      if (!body.id && web) return { id: appId, ...(await rotateGateway(owner, appId)) };
      return { id: appId };
    }
    case 'rotate_gateway': {
      const appId = id(body.id);
      const result = await rotateGateway(owner, appId);
      await audit('Issued a new gateway token', appId);
      return result;
    }
    case 'save_policy': {
      const decision = pick<Decision>(body.decision, ['allow', 'deny', 'bypass', 'service'], 'allow');
      const rules = parseRules(body.rules);
      rejectDropped(body.rules, rules, ['emails', 'domains', 'ips', 'excludeEmails']);
      const rawHours = (body.rules as { hours?: unknown } | undefined)?.hours;
      if (rawHours && !rules.hours) throw new ZtError('Choose two different hours between 0 and 24.');
      rules.groups = await ownedIds('zt_groups', owner, rules.groups);
      rules.serviceTokens = await ownedIds('zt_service_tokens', owner, rules.serviceTokens);
      const problem = policyProblem(decision, rules);
      if (problem) throw new ZtError(problem);
      const policyName = name(body.name);
      const policyId = await save('zt_policies', owner, body.id, { name: policyName, decision, rules, updated_at: new Date() });
      await audit(`Saved policy ${policyName}`);
      return { id: policyId };
    }
    case 'save_group': {
      const emails = cleanEmails(body.emails);
      const domains = cleanDomains(body.domains);
      rejectDropped(body, { emails, domains }, ['emails', 'domains']);
      if (!emails.length && !domains.length) throw new ZtError('Add at least one email or email domain.');
      const groupName = name(body.name);
      const groupId = await save('zt_groups', owner, body.id, { name: groupName, emails, domains });
      await audit(`Saved group ${groupName}`);
      return { id: groupId };
    }
    case 'create_token': {
      const tokenName = name(body.name);
      const clientId = `vh_${crypto.randomBytes(12).toString('hex')}`;
      const secret = newSecret('vht');
      const days = int(body.days, 0, 3650, 365);
      const tokenId = await save('zt_service_tokens', owner, null, {
        name: tokenName,
        client_id: clientId,
        secret_hash: hashSecret(secret),
        expires_at: days ? new Date(Date.now() + days * 86_400_000) : null,
      });
      await audit(`Created service token ${tokenName}`);
      return { id: tokenId, clientId, secret };
    }
    case 'rotate_token': {
      const secret = newSecret('vht');
      const row = await one<{ client_id: string; name: string }>(
        'UPDATE public.zt_service_tokens SET secret_hash = $3 WHERE id = $1 AND user_id = $2 AND revoked = false RETURNING client_id, name',
        [id(body.id), owner, hashSecret(secret)],
      );
      if (!row) throw new ZtError('Service token not found.', 404);
      await audit(`Rotated service token ${row.name}`);
      return { clientId: row.client_id, secret };
    }
    case 'revoke_token': {
      const row = await one<{ name: string }>('UPDATE public.zt_service_tokens SET revoked = true WHERE id = $1 AND user_id = $2 RETURNING name', [id(body.id), owner]);
      if (!row) throw new ZtError('Service token not found.', 404);
      await audit(`Revoked service token ${row.name}`);
      return {};
    }
    case 'save_rule': {
      const match = parseGatewayMatch(body.match);
      rejectDropped(body.match, match, ['ips', 'paths', 'methods']);
      if (!(match.ips.length + match.paths.length + match.methods.length + match.userAgents.length)) {
        throw new ZtError('Add an IP range, path, method, or user agent to match.');
      }
      const appId = body.appId ? (await ownedIds('zt_apps', owner, [id(body.appId)]))[0] : null;
      if (body.appId && !appId) throw new ZtError('Application not found.', 404);
      const ruleName = name(body.name);
      const ruleId = await save('zt_gateway_rules', owner, body.id, {
        name: ruleName,
        app_id: appId || null,
        priority: int(body.priority, 1, 10000, 100),
        match,
        action: pick(body.ruleAction, ['block', 'allow', 'rate_limit'] as const, 'block'),
        limit_per_minute: int(body.limitPerMinute, 1, 100000, 60),
        enabled: body.enabled !== false,
      });
      await audit(`Saved traffic rule ${ruleName}`);
      return { id: ruleId };
    }
    case 'delete': {
      const kind = String(body.kind || '');
      const table = Object.prototype.hasOwnProperty.call(DELETE_TABLES, kind) ? DELETE_TABLES[kind] : undefined;
      if (!table) throw new ZtError('Unknown record type.');
      const recordId = id(body.id);
      const row = await one<{ name: string }>(`DELETE FROM public.${table} WHERE id = $1 AND user_id = $2 RETURNING name`, [recordId, owner]);
      if (!row) throw new ZtError('Record not found.', 404);
      if (table === 'zt_apps') {
        await sql('UPDATE public.cloud_tunnels SET access_app_id = NULL, paused = true WHERE user_id = $1 AND access_app_id = $2', [owner, recordId]);
      }
      if (table === 'zt_policies') await sql('UPDATE public.zt_apps SET policy_ids = policy_ids - $2::text WHERE user_id = $1', [owner, recordId]);
      await audit(`Deleted ${String(body.kind)} ${row.name}`);
      return {};
    }
    case 'revoke_session': {
      await sql('UPDATE public.zt_sessions SET revoked_at = now() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL', [id(body.id), owner]);
      await audit('Revoked a session');
      return {};
    }
    case 'revoke_sessions': {
      const email = text(body.email, 254).toLowerCase();
      const appId = body.appId ? id(body.appId) : null;
      const rows = await sql(
        `UPDATE public.zt_sessions SET revoked_at = now()
         WHERE user_id = $1 AND revoked_at IS NULL AND ($2 = '' OR email = $2) AND ($3::uuid IS NULL OR app_id = $3::uuid)
         RETURNING id`,
        [owner, email, appId],
      );
      await audit(`Revoked ${rows.length} sessions${email ? ` for ${email}` : ''}`);
      return { revoked: rows.length };
    }
    case 'save_settings': {
      const allowEmailOtp = body.allowEmailOtp !== false;
      const allowPortalLogin = body.allowPortalLogin !== false;
      if (!allowEmailOtp && !allowPortalLogin) throw new ZtError('Keep at least one sign-in method on.');
      await sql(
        `INSERT INTO public.zt_settings (user_id, team_name, session_minutes, log_retention_days, allow_email_otp, allow_portal_login, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, now())
         ON CONFLICT (user_id) DO UPDATE SET team_name = EXCLUDED.team_name, session_minutes = EXCLUDED.session_minutes,
           log_retention_days = EXCLUDED.log_retention_days, allow_email_otp = EXCLUDED.allow_email_otp,
           allow_portal_login = EXCLUDED.allow_portal_login, updated_at = now()`,
        [owner, text(body.teamName), int(body.sessionMinutes, 5, 43200, 480), int(body.logRetentionDays, 1, 365, 30), allowEmailOtp, allowPortalLogin],
      );
      await audit('Updated Zero Trust settings');
      return {};
    }
    case 'test_access': {
      const app = await loadApp(id(body.appId));
      if (!app || app.userId !== owner) throw new ZtError('Application not found.', 404);
      const ctx = await appContext(app);
      return {
        verdict: evaluateAccess(
          ctx.policies,
          {
            email: text(body.email, 254).toLowerCase(),
            ip: text(body.ip, 64),
            mfa: body.mfa === true,
            serviceTokenId: body.serviceTokenId ? id(body.serviceTokenId) : undefined,
          },
          ctx.groups,
        ),
      };
    }
    default:
      throw new ZtError('Unsupported action.');
  }
}

async function rotateGateway(owner: string, appId: string) {
  const gatewayToken = newSecret('vhg');
  const row = await one(
    'UPDATE public.zt_apps SET gateway_hash = $3, gateway_prefix = $4, gateway_seen_at = NULL, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING id',
    [appId, owner, hashSecret(gatewayToken), gatewayToken.slice(0, 10)],
  );
  if (!row) throw new ZtError('Application not found.', 404);
  return { gatewayToken };
}
