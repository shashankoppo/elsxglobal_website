import crypto from 'crypto';
import { hashSecret, logEvent, newSecret, one, sql } from '@/lib/zerotrust/db';
import {
  cleanDomains,
  cleanEmails,
  cleanHttpUrl,
  cleanIds,
  cleanIps,
  cleanOrigin,
  cleanTags,
  isEmail,
  LOGIN_METHODS,
  validTimezone,
  evaluateAccess,
  list,
  parseGatewayMatch,
  parseRules,
  policyProblem,
  type Decision,
} from '@/lib/zerotrust/policy';
import { APP_KINDS, appContext, cleanListItems, LIST_MAX, loadApp, loadSettings, mapEvent, mapPolicy } from '@/lib/zerotrust/store';
import { cleanHttpsUrl, EVENT_KINDS, IDP_PROVIDERS, parseAppConfig, parseOrgConfig } from '@/lib/zerotrust/config';
import { discover } from '@/lib/zerotrust/idp';
import { sendMail } from '@/lib/zerotrust/notify';
import { createSigningKey, seal } from '@/lib/zerotrust/secrets';
import { deliverEvent, forgetStream } from '@/lib/zerotrust/stream';

export class ZtError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const LIMITS = { zt_apps: 50, zt_policies: 100, zt_groups: 100, zt_service_tokens: 50, zt_gateway_rules: 100, zt_idps: 10, zt_lists: 50, zt_users: 2000, zt_devices: 5000 } as const;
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
  idp: 'zt_idps',
  list: 'zt_lists',
  user: 'zt_users',
  device: 'zt_devices',
};

export const READ_ACTIONS = new Set(['test_access', 'search_events', 'export_config']);

export async function manageZeroTrust(owner: string, actor: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const action = String(body.action || '');
  const audit = (detail: string, appId?: string) => logEvent({ userId: owner, appId, kind: 'config', outcome: 'info', actor, detail });

  switch (action) {
    case 'save_app': {
      const kind = pick(body.kind, APP_KINDS, 'web');
      const web = kind === 'web' || kind === 'api';
      const linked = kind === 'saas' || kind === 'bookmark';
      const publicUrl = web || linked ? cleanHttpUrl(body.publicUrl) : '';
      if ((web || kind === 'bookmark') && !publicUrl) throw new ZtError('Enter the public URL people open, such as https://app.example.com.');
      const originUrl = linked ? '' : cleanOrigin(body.originUrl);
      if (!linked && !originUrl) throw new ZtError('Enter the origin, such as http://127.0.0.1:3000 or tcp://127.0.0.1:22.');
      if (web && originUrl?.startsWith('tcp://')) throw new ZtError('Web and API apps need an http or https origin.');
      const config = parseAppConfig(body.config);
      const rawConfig = (body.config || {}) as Record<string, unknown>;
      if (list(rawConfig.redirectUris).length > config.redirectUris.length) throw new ZtError('Redirect URIs must be full https:// addresses.');
      if (list(rawConfig.publicPaths).length > config.publicPaths.length) throw new ZtError('Public paths must start with / and name a path.');
      if (list(rawConfig.corsOrigins).length > config.corsOrigins.length) throw new ZtError('CORS origins must look like https://app.example.com.');
      if (kind === 'saas' && !config.redirectUris.length) throw new ZtError('Add at least one redirect URI from the application.');
      config.idpIds = await ownedIds('zt_idps', owner, config.idpIds);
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
        config,
        updated_at: new Date(),
      });
      await audit(`Saved application ${appName}`, appId);
      if (!body.id && web) return { id: appId, ...(await rotateGateway(owner, appId)) };
      if (kind === 'saas') {
        const existing = await one<{ client_secret_hash: string | null }>('SELECT client_secret_hash FROM public.zt_apps WHERE id = $1', [appId]);
        if (!existing?.client_secret_hash) return { id: appId, ...(await rotateClientSecret(owner, appId)) };
      }
      return { id: appId };
    }
    case 'rotate_client_secret': {
      const appId = id(body.id);
      const result = await rotateClientSecret(owner, appId);
      await audit('Issued a new single sign-on client secret', appId);
      return result;
    }
    case 'clone_app': {
      const app = await loadApp(id(body.id));
      if (!app || app.userId !== owner) throw new ZtError('Application not found.', 404);
      return manageZeroTrust(owner, actor, { ...app, id: undefined, action: 'save_app', name: `${app.name.slice(0, 70)} copy`, enabled: false });
    }
    case 'toggle_app': {
      const row = await one<{ id: string; name: string; enabled: boolean }>(
        'UPDATE public.zt_apps SET enabled = NOT enabled, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING id, name, enabled',
        [id(body.id), owner],
      );
      if (!row) throw new ZtError('Application not found.', 404);
      await audit(`${row.enabled ? 'Enabled' : 'Disabled'} application ${row.name}`, row.id);
      return {};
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
      rejectDropped(body.rules, rules, ['emails', 'domains', 'ips', 'excludeEmails', 'excludeDomains', 'excludeIps', 'countries', 'excludeCountries']);
      const raw = (body.rules || {}) as { hours?: unknown; timezone?: unknown; expiresAt?: unknown };
      if (raw.hours && !rules.hours) throw new ZtError('Choose two different hours between 0 and 24.');
      if (raw.timezone && !validTimezone(String(raw.timezone))) throw new ZtError('Enter a valid time zone, such as Asia/Kolkata.');
      if (raw.expiresAt && !rules.expiresAt) throw new ZtError('Enter a valid expiry date.');
      rules.groups = await ownedIds('zt_groups', owner, rules.groups);
      rules.excludeGroups = await ownedIds('zt_groups', owner, rules.excludeGroups);
      const required = await ownedIds('zt_groups', owner, rules.requireGroups);
      if (required.length !== rules.requireGroups.length) throw new ZtError('A required group no longer exists.');
      rules.includeLists = await ownedIds('zt_lists', owner, rules.includeLists);
      rules.excludeLists = await ownedIds('zt_lists', owner, rules.excludeLists);
      const ipLists = await ownedIds('zt_lists', owner, rules.ipLists);
      if (ipLists.length !== rules.ipLists.length) throw new ZtError('An IP list no longer exists.');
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
      const allowedIps = cleanIps(body.allowedIps);
      rejectDropped(body, { allowedIps }, ['allowedIps']);
      const tokenId = await save('zt_service_tokens', owner, null, {
        name: tokenName,
        allowed_ips: allowedIps,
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
      rejectDropped(body.match, match, ['ips', 'paths', 'methods', 'countries']);
      match.ipLists = await ownedIds('zt_lists', owner, match.ipLists);
      if (!(match.ips.length + match.paths.length + match.methods.length + match.userAgents.length + match.countries.length + match.ipLists.length)) {
        throw new ZtError('Add an IP range, path, method, country, or user agent to match.');
      }
      const appId = body.appId ? (await ownedIds('zt_apps', owner, [id(body.appId)]))[0] : null;
      if (body.appId && !appId) throw new ZtError('Application not found.', 404);
      const ruleName = name(body.name);
      const ruleId = await save('zt_gateway_rules', owner, body.id, {
        name: ruleName,
        app_id: appId || null,
        priority: int(body.priority, 1, 10000, 100),
        match,
        action: pick(body.ruleAction, ['block', 'allow', 'rate_limit', 'log'] as const, 'block'),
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
      if (table === 'zt_lists' || table === 'zt_groups') {
        const used = await one<{ name: string }>('SELECT name FROM public.zt_policies WHERE user_id = $1 AND rules::text LIKE $2 LIMIT 1', [owner, `%${recordId}%`]);
        if (used) throw new ZtError(`Remove this from the policy ${used.name} first.`, 409);
        if (table === 'zt_lists') {
          const rule = await one<{ name: string }>('SELECT name FROM public.zt_gateway_rules WHERE user_id = $1 AND match::text LIKE $2 LIMIT 1', [owner, `%${recordId}%`]);
          if (rule) throw new ZtError(`Remove this from the traffic rule ${rule.name} first.`, 409);
          if ((await loadSettings(owner)).config.blockedLists.includes(recordId)) throw new ZtError('Remove this from the organisation blocklist first.', 409);
        }
      }
      const label = table === 'zt_users' ? 'email' : 'name';
      const row = await one<{ name: string }>(`DELETE FROM public.${table} WHERE id = $1 AND user_id = $2 RETURNING ${label} AS name`, [recordId, owner]);
      if (!row) throw new ZtError('Record not found.', 404);
      if (table === 'zt_users') await revokeUser(owner, row.name);
      if (table === 'zt_devices') await sql(`UPDATE public.zt_sessions SET revoked_at = now() WHERE user_id = $1 AND context->>'deviceId' = $2 AND revoked_at IS NULL`, [owner, recordId]);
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
      if (!appId) {
        await sql(`DELETE FROM public.zt_challenges WHERE kind IN ('launcher', 'pending', 'code') AND ($2 = '' OR email = $2) AND app_id IN (SELECT id FROM public.zt_apps WHERE user_id = $1)`, [owner, email]);
      }
      await audit(`Revoked ${rows.length} sessions${email ? ` for ${email}` : ''}`);
      return { revoked: rows.length };
    }
    case 'save_settings': {
      const allowEmailOtp = body.allowEmailOtp !== false;
      const allowPortalLogin = body.allowPortalLogin !== false;
      if (!allowEmailOtp && !allowPortalLogin && !(await one('SELECT id FROM public.zt_idps WHERE user_id = $1 AND enabled LIMIT 1', [owner]))) {
        throw new ZtError('Keep at least one sign-in method on, or add an identity provider.');
      }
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
            method: pick(body.method, LOGIN_METHODS, 'otp'),
            country: text(body.country, 2).toUpperCase(),
            idpGroups: cleanTags(body.idpGroups),
            deviceApproved: body.deviceApproved === true,
            os: text(body.os, 20),
            approvals: body.approved === true ? ctx.policies.map((p) => p.id) : [],
          },
          ctx.groups,
          ctx.lists,
        ),
      };
    }
    case 'save_org': {
      const current = (await loadSettings(owner)).config;
      const raw = (body.config || {}) as Record<string, unknown>;
      const next = parseOrgConfig({ ...current, ...raw, webhookSecret: current.webhookSecret });
      rejectDropped(raw, next, ['blockedEmails', 'blockedDomains', 'blockedIps']);
      next.blockedLists = await ownedIds('zt_lists', owner, next.blockedLists);
      for (const key of ['webhookUrl', 'brandLogo', 'supportUrl'] as const) {
        if (raw[key] && !next[key]) throw new ZtError('Links must start with https://.');
      }
      let webhookSecret: string | undefined;
      if (next.webhookUrl && (!next.webhookSecret || body.rotateWebhook === true)) {
        webhookSecret = newSecret('vhw');
        next.webhookSecret = seal(webhookSecret);
      }
      const slug = body.slug === undefined ? undefined : text(body.slug, 40).toLowerCase();
      if (slug && !/^[a-z0-9][a-z0-9-]{2,39}$/.test(slug)) throw new ZtError('The launcher address needs 3 to 40 letters, numbers, or hyphens.');
      if (slug && (await one('SELECT 1 FROM public.zt_settings WHERE slug = $1 AND user_id <> $2', [slug, owner]))) throw new ZtError('That launcher address is taken.', 409);
      await sql(
        `INSERT INTO public.zt_settings (user_id, config, slug) VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET config = EXCLUDED.config, slug = CASE WHEN $4 THEN EXCLUDED.slug ELSE public.zt_settings.slug END, updated_at = now()`,
        [owner, JSON.stringify(next), slug || null, slug !== undefined],
      );
      forgetStream(owner);
      await audit(next.lockdown !== current.lockdown ? `Emergency lockdown ${next.lockdown ? 'enabled' : 'disabled'}` : 'Updated organisation security settings');
      return webhookSecret ? { webhookSecret } : {};
    }
    case 'test_webhook': {
      const config = (await loadSettings(owner)).config;
      if (!config.webhookUrl) throw new ZtError('Save a webhook URL first.');
      const status = await deliverEvent(config, { kind: 'config', outcome: 'info', actor, detail: 'Test event' }).catch(() => 0);
      if (status < 200 || status >= 300) throw new ZtError(status ? `The webhook answered with status ${status}.` : 'The webhook could not be reached. Use a public https address.');
      return { status };
    }
    case 'rotate_signing_key':
      await createSigningKey(owner);
      await audit('Rotated the identity signing key');
      return {};
    case 'save_idp': {
      const provider = pick(body.provider, IDP_PROVIDERS.map((p) => p.id), 'oidc');
      const idpName = name(body.name);
      const clientId = text(body.clientId, 300);
      if (!clientId) throw new ZtError('Enter the client ID from your identity provider.');
      let issuer = 'https://github.com';
      if (provider !== 'github') {
        issuer = cleanHttpsUrl(body.issuer).replace(/\/+$/, '');
        if (!issuer) throw new ZtError('Enter the issuer URL, starting with https://.');
        try {
          issuer = (await discover(issuer)).value.issuer;
        } catch {
          throw new ZtError('Could not read OpenID configuration from that issuer URL.');
        }
      }
      const secret = String(body.clientSecret || '').trim().slice(0, 1000);
      if (!body.id && !secret) throw new ZtError('Enter the client secret from your identity provider.');
      const fields: Record<string, unknown> = {
        name: idpName,
        provider,
        issuer,
        client_id: clientId,
        groups_claim: text(body.groupsClaim, 60) || 'groups',
        trust_email: body.trustEmail === true,
        enabled: body.enabled !== false,
      };
      if (secret) fields.secret_cipher = seal(secret);
      const idpId = await save('zt_idps', owner, body.id, fields);
      await audit(`Saved identity provider ${idpName}`);
      return { id: idpId };
    }
    case 'save_list': {
      const kind = pick(body.kind, ['ip', 'email', 'domain'] as const, 'ip');
      const given = list(body.items, LIST_MAX + 1);
      if (given.length > LIST_MAX) throw new ZtError(`A list holds up to ${LIST_MAX} entries.`);
      const items = cleanListItems(kind, given);
      if (items.length < given.length) {
        const kept = new Set(items);
        throw new ZtError(`Check this entry: ${(given.find((g) => !kept.has(g.toLowerCase().replace(/^@/, ''))) || given[0]).slice(0, 80)}`);
      }
      if (!items.length) throw new ZtError('Add at least one entry.');
      if (body.id) {
        const prev = await one<{ kind: string }>('SELECT kind FROM public.zt_lists WHERE id = $1 AND user_id = $2', [id(body.id), owner]);
        if (prev && prev.kind !== kind) throw new ZtError('Create a new list to change its type.');
      }
      const listName = name(body.name);
      const listId = await save('zt_lists', owner, body.id, { name: listName, kind, items });
      await audit(`Saved list ${listName}`);
      return { id: listId };
    }
    case 'add_users': {
      const emails = cleanEmails(body.emails);
      rejectDropped(body, { emails }, ['emails']);
      if (!emails.length) throw new ZtError('Add at least one email address.');
      const count = await one<{ n: number }>('SELECT count(*)::int AS n FROM public.zt_users WHERE user_id = $1', [owner]);
      if ((count?.n || 0) + emails.length > LIMITS.zt_users) throw new ZtError(`This account has reached the limit of ${LIMITS.zt_users}.`, 409);
      await sql(`INSERT INTO public.zt_users (user_id, email) SELECT $1, unnest($2::text[]) ON CONFLICT (user_id, email) DO NOTHING`, [owner, emails]);
      if (body.groupId) {
        const group = await one<{ emails: unknown }>('SELECT emails FROM public.zt_groups WHERE id = $1 AND user_id = $2', [id(body.groupId), owner]);
        if (!group) throw new ZtError('Group not found.', 404);
        const merged = Array.from(new Set([...cleanEmails(group.emails), ...emails]));
        if (merged.length > 200) throw new ZtError('A group holds up to 200 emails. Use a list for larger teams.');
        await sql('UPDATE public.zt_groups SET emails = $3 WHERE id = $1 AND user_id = $2', [id(body.groupId), owner, JSON.stringify(merged)]);
      }
      await audit(`Added ${emails.length} people to the directory`);
      return { added: emails.length };
    }
    case 'set_user_status': {
      const status = pick(body.status, ['active', 'blocked'] as const, 'active');
      const row = await one<{ email: string }>('UPDATE public.zt_users SET status = $3 WHERE id = $1 AND user_id = $2 RETURNING email', [id(body.id), owner, status]);
      if (!row) throw new ZtError('Person not found.', 404);
      if (status === 'blocked') await revokeUser(owner, row.email);
      await audit(`${status === 'blocked' ? 'Blocked' : 'Unblocked'} ${row.email}`);
      return {};
    }
    case 'offboard_user': {
      const email = text(body.email, 254).toLowerCase();
      if (!isEmail(email)) throw new ZtError('Person not found.', 404);
      await sql(`INSERT INTO public.zt_users (user_id, email, status) VALUES ($1, $2, 'blocked') ON CONFLICT (user_id, email) DO UPDATE SET status = 'blocked'`, [owner, email]);
      await sql('UPDATE public.zt_groups SET emails = emails - $2::text WHERE user_id = $1', [owner, email]);
      await sql(`UPDATE public.zt_lists SET items = items - $2::text WHERE user_id = $1 AND kind = 'email'`, [owner, email]);
      await sql(`UPDATE public.zt_policies SET rules = jsonb_set(rules, '{emails}', (rules->'emails') - $2::text) WHERE user_id = $1 AND decision = 'allow' AND rules->'emails' ? $2::text`, [owner, email]);
      await sql(`UPDATE public.zt_devices SET status = 'blocked' WHERE user_id = $1 AND email = $2`, [owner, email]);
      await revokeUser(owner, email);
      await audit(`Offboarded ${email}`);
      return {};
    }
    case 'set_device_status': {
      const status = pick(body.status, ['pending', 'approved', 'blocked'] as const, 'pending');
      const row = await one<{ id: string; email: string; name: string }>('UPDATE public.zt_devices SET status = $3 WHERE id = $1 AND user_id = $2 RETURNING id, email, name', [id(body.id), owner, status]);
      if (!row) throw new ZtError('Device not found.', 404);
      if (status === 'blocked') await sql(`UPDATE public.zt_sessions SET revoked_at = now() WHERE user_id = $1 AND context->>'deviceId' = $2 AND revoked_at IS NULL`, [owner, row.id]);
      await audit(`Marked ${row.name} of ${row.email} as ${status}`);
      return {};
    }
    case 'decide_request': {
      const status = pick(body.status, ['approved', 'denied', 'revoked'] as const, 'denied');
      const req = await one<{ id: string; app_id: string; email: string; policy_id: string | null; status: string }>(
        'SELECT id, app_id, email, policy_id, status FROM public.zt_requests WHERE id = $1 AND user_id = $2',
        [id(body.id), owner],
      );
      if (!req) throw new ZtError('Request not found.', 404);
      if ((status === 'revoked') !== (req.status === 'approved') || (status !== 'revoked' && req.status !== 'pending')) throw new ZtError('This request was already handled.', 409);
      const policyRow = req.policy_id ? await one('SELECT * FROM public.zt_policies WHERE id = $1 AND user_id = $2', [req.policy_id, owner]) : null;
      const minutes = int(body.minutes, 5, 43200, policyRow ? mapPolicy(policyRow).rules.approvalMinutes : 240);
      const updated = await one(
        `UPDATE public.zt_requests SET status = $3, decided_by = $4, decided_at = now(), expires_at = $5 WHERE id = $1 AND user_id = $2 AND status = $6 RETURNING id`,
        [req.id, owner, status, actor, status === 'approved' ? new Date(Date.now() + minutes * 60_000) : null, req.status],
      );
      if (!updated) throw new ZtError('This request was already handled.', 409);
      if (status === 'revoked') await sql('UPDATE public.zt_sessions SET revoked_at = now() WHERE user_id = $1 AND app_id = $2 AND email = $3 AND revoked_at IS NULL', [owner, req.app_id, req.email]);
      const app = await loadApp(req.app_id);
      await logEvent({ userId: owner, appId: req.app_id, kind: 'approval', outcome: status === 'approved' ? 'allowed' : 'denied', actor, detail: `${status} access for ${req.email}` });
      if (app) {
        void sendMail(req.email, `Your access request for ${app.name} was ${status}`, [
          status === 'approved' ? `You can open ${app.name} for the next ${minutes} minutes.` : `Your access request for ${app.name} was ${status}.`,
          ...(status === 'approved' && app.publicUrl ? [app.publicUrl] : []),
        ]);
      }
      return {};
    }
    case 'search_events': {
      const q = text(body.q, 120);
      const kind = pick(body.kind, EVENT_KINDS, '' as (typeof EVENT_KINDS)[number]);
      const outcome = pick(body.outcome, ['allowed', 'denied', 'info', ''] as const, '');
      const appId = body.appId ? id(body.appId) : null;
      const days = int(body.days, 1, 365, 30);
      const rows = await sql(
        `SELECT * FROM public.zt_events WHERE user_id = $1 AND created_at > now() - make_interval(days => $2::int)
           AND ($3 = '' OR kind = $3) AND ($4 = '' OR outcome = $4) AND ($5::uuid IS NULL OR app_id = $5::uuid)
           AND ($6 = '' OR strpos(lower(actor || ' ' || ip || ' ' || detail), lower($6)) > 0)
         ORDER BY created_at DESC LIMIT 1000`,
        [owner, days, kind, outcome, appId, q],
      );
      return { events: rows.map(mapEvent) };
    }
    case 'export_config': {
      const [groups, lists, policies, apps, rules] = await Promise.all([
        sql('SELECT id, name, emails, domains FROM public.zt_groups WHERE user_id = $1', [owner]),
        sql('SELECT id, name, kind, items FROM public.zt_lists WHERE user_id = $1', [owner]),
        sql('SELECT id, name, decision, rules FROM public.zt_policies WHERE user_id = $1', [owner]),
        sql('SELECT name, kind, public_url, origin_url, path_prefix, policy_ids, session_minutes, launcher, config FROM public.zt_apps WHERE user_id = $1', [owner]),
        sql('SELECT name, priority, match, action, limit_per_minute, enabled FROM public.zt_gateway_rules WHERE user_id = $1 AND app_id IS NULL', [owner]),
      ]);
      return { export: { format: 'vaulthost-zerotrust-v1', exportedAt: new Date().toISOString(), groups, lists, policies, apps, rules } };
    }
    case 'import_config': {
      const data = (body.data || {}) as Record<string, unknown>;
      if (data.format !== 'vaulthost-zerotrust-v1') throw new ZtError('Choose a Zero Trust export file.');
      const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
      const map = new Map<string, string>();
      const remap = (v: unknown) => cleanIds(v).map((x) => map.get(x)).filter((x): x is string => Boolean(x));
      const run = (payload: Record<string, unknown>) => manageZeroTrust(owner, actor, payload);
      let imported = 0;
      const skipped: string[] = [];
      const attempt = async (label: unknown, fn: () => Promise<void>) => {
        try {
          await fn();
          imported += 1;
        } catch (e) {
          if (!(e instanceof ZtError)) throw e;
          skipped.push(`${text(label)}: ${e.message}`);
        }
      };
      for (const g of arr(data.groups).slice(0, 100)) await attempt(g.name, async () => void map.set(String(g.id), String((await run({ action: 'save_group', name: g.name, emails: g.emails, domains: g.domains })).id)));
      for (const l of arr(data.lists).slice(0, 50)) await attempt(l.name, async () => void map.set(String(l.id), String((await run({ action: 'save_list', name: l.name, kind: l.kind, items: l.items })).id)));
      for (const p of arr(data.policies).slice(0, 100)) {
        await attempt(p.name, async () => {
          const r = parseRules(p.rules);
          for (const key of ['groups', 'requireGroups', 'excludeGroups', 'includeLists', 'ipLists', 'excludeLists'] as const) {
            const next = remap(r[key]);
            if (next.length !== r[key].length) throw new ZtError('A referenced group or list is missing.');
            r[key] = next;
          }
          r.serviceTokens = [];
          map.set(String(p.id), String((await run({ action: 'save_policy', name: p.name, decision: p.decision, rules: r })).id));
        });
      }
      for (const a of arr(data.apps).slice(0, 50)) {
        await attempt(a.name, async () => {
          const wanted = cleanIds(a.policy_ids);
          const policyIds = remap(wanted);
          if (policyIds.length !== wanted.length) throw new ZtError('A referenced policy was not imported.');
          await run({ action: 'save_app', name: a.name, kind: a.kind, publicUrl: a.public_url, originUrl: a.origin_url, pathPrefix: a.path_prefix, policyIds, sessionMinutes: a.session_minutes, launcher: a.launcher, enabled: false, config: { ...parseAppConfig(a.config), idpIds: [] } });
        });
      }
      for (const r of arr(data.rules).slice(0, 100)) {
        await attempt(r.name, async () => {
          const m = parseGatewayMatch(r.match);
          const ipLists = remap(m.ipLists);
          if (ipLists.length !== m.ipLists.length) throw new ZtError('A referenced list is missing.');
          await run({ action: 'save_rule', name: r.name, priority: r.priority, match: { ...m, ipLists }, ruleAction: r.action, limitPerMinute: r.limit_per_minute, enabled: r.enabled });
        });
      }
      return { imported, skipped };
    }
    default:
      throw new ZtError('Unsupported action.');
  }
}

async function revokeUser(owner: string, email: string) {
  await sql('UPDATE public.zt_sessions SET revoked_at = now() WHERE user_id = $1 AND email = $2 AND revoked_at IS NULL', [owner, email]);
  await sql(`UPDATE public.zt_requests SET status = 'revoked' WHERE user_id = $1 AND email = $2 AND status IN ('pending', 'approved')`, [owner, email]);
  await sql('DELETE FROM public.zt_challenges WHERE email = $2 AND app_id IN (SELECT id FROM public.zt_apps WHERE user_id = $1)', [owner, email]);
}

async function rotateClientSecret(owner: string, appId: string) {
  const clientSecret = newSecret('vho');
  const row = await one(`UPDATE public.zt_apps SET client_secret_hash = $3, updated_at = now() WHERE id = $1 AND user_id = $2 AND kind = 'saas' RETURNING id`, [appId, owner, hashSecret(clientSecret)]);
  if (!row) throw new ZtError('Application not found.', 404);
  return { oidcClientId: appId, oidcClientSecret: clientSecret };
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
