import { iso, one, sql } from '@/lib/zerotrust/db';
import { parseAppConfig, parseOrgConfig, type AppConfig, type OrgConfig } from '@/lib/zerotrust/config';
import {
  cleanDomains,
  cleanEmails,
  cleanIds,
  cleanIps,
  cleanTags,
  parseGatewayMatch,
  parseRules,
  type Decision,
  type GatewayRule,
  type Group,
  type Policy,
  type ZtList,
} from '@/lib/zerotrust/policy';

type Row = Record<string, unknown>;

export const APP_KINDS = ['web', 'api', 'ssh', 'tcp', 'saas', 'bookmark'] as const;

export type ZtApp = {
  id: string;
  userId: string;
  name: string;
  kind: (typeof APP_KINDS)[number];
  publicUrl: string;
  originUrl: string;
  pathPrefix: string;
  policyIds: string[];
  sessionMinutes: number;
  enabled: boolean;
  launcher: boolean;
  gatewayPrefix: string | null;
  gatewaySeenAt: string | null;
  gatewayInfo: Record<string, unknown>;
  config: AppConfig;
  createdAt: string | null;
};

export type ZtSettings = {
  teamName: string;
  sessionMinutes: number;
  logRetentionDays: number;
  allowEmailOtp: boolean;
  allowPortalLogin: boolean;
  slug: string;
  config: OrgConfig;
};

export type ZtIdp = {
  id: string;
  name: string;
  provider: string;
  issuer: string;
  clientId: string;
  groupsClaim: string;
  trustEmail: boolean;
  enabled: boolean;
};

export const DEFAULT_SETTINGS: ZtSettings = {
  teamName: '',
  sessionMinutes: 480,
  logRetentionDays: 30,
  allowEmailOtp: true,
  allowPortalLogin: true,
  slug: '',
  config: parseOrgConfig({}),
};

export function mapApp(r: Row): ZtApp {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    name: String(r.name),
    kind: r.kind as ZtApp['kind'],
    publicUrl: String(r.public_url || ''),
    originUrl: String(r.origin_url || ''),
    pathPrefix: String(r.path_prefix || '/'),
    policyIds: cleanIds(r.policy_ids),
    sessionMinutes: Number(r.session_minutes) || 480,
    enabled: r.enabled !== false,
    launcher: r.launcher !== false,
    gatewayPrefix: r.gateway_prefix ? String(r.gateway_prefix) : null,
    gatewaySeenAt: iso(r.gateway_seen_at),
    gatewayInfo: (r.gateway_info as Record<string, unknown>) || {},
    config: parseAppConfig(r.config),
    createdAt: iso(r.created_at),
  };
}

export const mapPolicy = (r: Row): Policy => ({
  id: String(r.id),
  name: String(r.name),
  decision: r.decision as Decision,
  rules: parseRules(r.rules),
});

export const mapGroup = (r: Row): Group => ({
  id: String(r.id),
  name: String(r.name),
  emails: cleanEmails(r.emails),
  domains: cleanDomains(r.domains),
});

export const LIST_MAX = 1000;

export function cleanListItems(kind: ZtList['kind'], items: unknown): string[] {
  if (kind === 'ip') return cleanIps(items, LIST_MAX);
  if (kind === 'email') return cleanEmails(items, LIST_MAX);
  return cleanDomains(items, LIST_MAX);
}

export const mapList = (r: Row): ZtList => {
  const kind = r.kind as ZtList['kind'];
  return { id: String(r.id), name: String(r.name), kind, items: cleanListItems(kind, r.items) };
};

export const mapIdp = (r: Row): ZtIdp => ({
  id: String(r.id),
  name: String(r.name),
  provider: String(r.provider),
  issuer: String(r.issuer || ''),
  clientId: String(r.client_id),
  groupsClaim: String(r.groups_claim || 'groups'),
  trustEmail: r.trust_email === true,
  enabled: r.enabled !== false,
});

export const mapRule = (r: Row): GatewayRule => ({
  id: String(r.id),
  name: String(r.name),
  appId: r.app_id ? String(r.app_id) : null,
  priority: Number(r.priority) || 0,
  match: parseGatewayMatch(r.match),
  action: r.action as GatewayRule['action'],
  limitPerMinute: Number(r.limit_per_minute) || 60,
  enabled: r.enabled !== false,
});

export function mapSettings(r: Row | null): ZtSettings {
  if (!r) return { ...DEFAULT_SETTINGS };
  return {
    teamName: String(r.team_name || ''),
    sessionMinutes: Number(r.session_minutes) || 480,
    logRetentionDays: Number(r.log_retention_days) || 30,
    allowEmailOtp: r.allow_email_otp !== false,
    allowPortalLogin: r.allow_portal_login !== false,
    slug: String(r.slug || ''),
    config: parseOrgConfig(r.config),
  };
}

export async function loadSettings(userId: string): Promise<ZtSettings> {
  return mapSettings(await one('SELECT * FROM public.zt_settings WHERE user_id = $1', [userId]));
}

export async function loadApp(id: string): Promise<ZtApp | null> {
  const row = await one('SELECT * FROM public.zt_apps WHERE id = $1', [id]);
  return row ? mapApp(row) : null;
}

export async function appContext(app: ZtApp) {
  const [policies, groups, settings, lists, idps] = await Promise.all([
    app.policyIds.length
      ? sql('SELECT * FROM public.zt_policies WHERE user_id = $1 AND id = ANY($2::uuid[])', [app.userId, app.policyIds])
      : Promise.resolve([] as Row[]),
    sql('SELECT * FROM public.zt_groups WHERE user_id = $1', [app.userId]),
    loadSettings(app.userId),
    sql('SELECT * FROM public.zt_lists WHERE user_id = $1', [app.userId]),
    sql('SELECT id, name, provider, issuer, client_id, groups_claim, trust_email, enabled FROM public.zt_idps WHERE user_id = $1 AND enabled ORDER BY created_at', [app.userId]),
  ]);
  const byId = new Map(policies.map((r) => [String(r.id), mapPolicy(r)]));
  const allowed = app.config.idpIds;
  return {
    policies: app.policyIds.map((id) => byId.get(id)).filter((p): p is Policy => Boolean(p)),
    groups: groups.map(mapGroup),
    settings,
    lists: lists.map(mapList),
    idps: idps.map(mapIdp).filter((i) => !allowed.length || allowed.includes(i.id)),
  };
}

export const mapEvent = (r: Row) => ({
  id: String(r.id),
  appId: r.app_id ? String(r.app_id) : null,
  tunnelId: r.tunnel_id ? String(r.tunnel_id) : null,
  kind: String(r.kind),
  outcome: String(r.outcome),
  actor: String(r.actor || ''),
  ip: String(r.ip || ''),
  detail: String(r.detail || ''),
  createdAt: iso(r.created_at),
});

export async function loadDesk(userId: string) {
  const settings = await loadSettings(userId);
  await sql(`DELETE FROM public.zt_events WHERE user_id = $1 AND created_at < now() - ($2 || ' days')::interval`, [
    userId,
    String(settings.logRetentionDays),
  ]);
  const [apps, policies, groups, tokens, rules, sessions, events, stats, tunnels, idps, lists, users, devices, requests, key, top] = await Promise.all([
    sql('SELECT * FROM public.zt_apps WHERE user_id = $1 ORDER BY created_at DESC', [userId]),
    sql('SELECT * FROM public.zt_policies WHERE user_id = $1 ORDER BY created_at DESC', [userId]),
    sql('SELECT * FROM public.zt_groups WHERE user_id = $1 ORDER BY created_at DESC', [userId]),
    sql('SELECT * FROM public.zt_service_tokens WHERE user_id = $1 ORDER BY created_at DESC', [userId]),
    sql('SELECT * FROM public.zt_gateway_rules WHERE user_id = $1 ORDER BY priority, created_at', [userId]),
    sql(
      `SELECT * FROM public.zt_sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()
       ORDER BY last_seen_at DESC LIMIT 200`,
      [userId],
    ),
    sql('SELECT * FROM public.zt_events WHERE user_id = $1 ORDER BY created_at DESC LIMIT 300', [userId]),
    sql(
      `SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              count(*) FILTER (WHERE outcome = 'allowed')::int AS allowed,
              count(*) FILTER (WHERE outcome = 'denied')::int AS denied
       FROM public.zt_events WHERE user_id = $1 AND created_at > now() - interval '14 days'
       GROUP BY 1 ORDER BY 1`,
      [userId],
    ),
    sql('SELECT id, name, access_app_id, last_seen_at, paused FROM public.cloud_tunnels WHERE user_id = $1 ORDER BY created_at DESC', [userId]),
    sql('SELECT id, name, provider, issuer, client_id, groups_claim, trust_email, enabled FROM public.zt_idps WHERE user_id = $1 ORDER BY created_at', [userId]),
    sql('SELECT * FROM public.zt_lists WHERE user_id = $1 ORDER BY created_at DESC', [userId]),
    sql('SELECT * FROM public.zt_users WHERE user_id = $1 ORDER BY last_login_at DESC NULLS LAST, created_at DESC LIMIT 500', [userId]),
    sql('SELECT * FROM public.zt_devices WHERE user_id = $1 ORDER BY last_seen_at DESC LIMIT 300', [userId]),
    sql(`SELECT * FROM public.zt_requests WHERE user_id = $1 ORDER BY (status = 'pending') DESC, created_at DESC LIMIT 200`, [userId]),
    one('SELECT kid, created_at FROM public.zt_keys WHERE user_id = $1', [userId]),
    sql(
      `WITH recent AS (SELECT * FROM public.zt_events WHERE user_id = $1 AND created_at > now() - interval '7 days')
       (SELECT 'app' AS bucket, app_id::text AS label, count(*)::int AS n FROM recent WHERE app_id IS NOT NULL AND outcome = 'allowed' GROUP BY 2 ORDER BY 3 DESC LIMIT 6)
       UNION ALL
       (SELECT 'denied_ip', ip, count(*)::int FROM recent WHERE outcome = 'denied' AND ip <> '' GROUP BY 2 ORDER BY 3 DESC LIMIT 6)
       UNION ALL
       (SELECT 'user', actor, count(*)::int FROM recent WHERE kind = 'login' AND outcome = 'allowed' AND actor <> '' GROUP BY 2 ORDER BY 3 DESC LIMIT 6)
       UNION ALL
       (SELECT 'kind', kind, count(*)::int FROM recent GROUP BY 2 ORDER BY 3 DESC LIMIT 10)`,
      [userId],
    ),
  ]);
  const bucket = (name: string) => top.filter((r) => r.bucket === name).map((r) => ({ label: String(r.label), n: Number(r.n) }));
  return {
    settings: { ...settings, config: { ...settings.config, webhookSecret: settings.config.webhookSecret ? 'set' : '' } },
    apps: apps.map(mapApp),
    policies: policies.map(mapPolicy),
    groups: groups.map(mapGroup),
    idps: idps.map(mapIdp),
    lists: lists.map(mapList),
    signingKey: key ? { kid: String(key.kid), createdAt: iso(key.created_at) } : null,
    insights: { apps: bucket('app'), deniedIps: bucket('denied_ip'), users: bucket('user'), kinds: bucket('kind') },
    users: users.map((r) => ({
      id: String(r.id),
      email: String(r.email),
      name: String(r.name || ''),
      status: String(r.status) as 'active' | 'blocked',
      idpGroups: cleanTags(r.idp_groups),
      lastMethod: String(r.last_method || ''),
      lastIp: String(r.last_ip || ''),
      lastCountry: String(r.last_country || ''),
      lastLoginAt: iso(r.last_login_at),
      loginCount: Number(r.login_count) || 0,
      createdAt: iso(r.created_at),
    })),
    devices: devices.map((r) => ({
      id: String(r.id),
      email: String(r.email),
      name: String(r.name || ''),
      os: String(r.os || ''),
      browser: String(r.browser || ''),
      status: String(r.status) as 'pending' | 'approved' | 'blocked',
      lastIp: String(r.last_ip || ''),
      lastSeenAt: iso(r.last_seen_at),
      createdAt: iso(r.created_at),
    })),
    requests: requests.map((r) => ({
      id: String(r.id),
      appId: String(r.app_id),
      policyId: r.policy_id ? String(r.policy_id) : null,
      email: String(r.email),
      reason: String(r.reason || ''),
      status: String(r.status) as 'pending' | 'approved' | 'denied' | 'revoked',
      decidedBy: String(r.decided_by || ''),
      decidedAt: iso(r.decided_at),
      expiresAt: iso(r.expires_at),
      ip: String(r.ip || ''),
      createdAt: iso(r.created_at),
    })),
    tokens: tokens.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      clientId: String(r.client_id),
      expiresAt: iso(r.expires_at),
      lastUsedAt: iso(r.last_used_at),
      revoked: r.revoked === true,
      allowedIps: cleanIps(r.allowed_ips),
      createdAt: iso(r.created_at),
    })),
    rules: rules.map(mapRule),
    sessions: sessions.map((r) => {
      const c = (r.context || {}) as Record<string, unknown>;
      return {
        id: String(r.id),
        appId: String(r.app_id),
        email: String(r.email),
        method: String(r.method),
        ip: String(r.ip || ''),
        userAgent: String(r.user_agent || ''),
        country: String(c.country || ''),
        purpose: String(c.purpose || ''),
        policy: String(c.policy || ''),
        expiresAt: iso(r.expires_at),
        lastSeenAt: iso(r.last_seen_at),
        createdAt: iso(r.created_at),
      };
    }),
    events: events.map(mapEvent),
    daily: stats.map((r) => ({ day: String(r.day), allowed: Number(r.allowed), denied: Number(r.denied) })),
    tunnels: tunnels.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      accessAppId: r.access_app_id ? String(r.access_app_id) : null,
      lastSeenAt: iso(r.last_seen_at),
      paused: r.paused === true,
    })),
  };
}

export type ZtDesk = Awaited<ReturnType<typeof loadDesk>>;
