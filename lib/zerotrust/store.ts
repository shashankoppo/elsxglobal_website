import { iso, one, sql } from '@/lib/zerotrust/db';
import {
  cleanDomains,
  cleanEmails,
  cleanIds,
  parseGatewayMatch,
  parseRules,
  type Decision,
  type GatewayRule,
  type Group,
  type Policy,
} from '@/lib/zerotrust/policy';

type Row = Record<string, unknown>;

export type ZtApp = {
  id: string;
  userId: string;
  name: string;
  kind: 'web' | 'api' | 'ssh' | 'tcp';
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
  createdAt: string | null;
};

export type ZtSettings = {
  teamName: string;
  sessionMinutes: number;
  logRetentionDays: number;
  allowEmailOtp: boolean;
  allowPortalLogin: boolean;
};

export const DEFAULT_SETTINGS: ZtSettings = {
  teamName: '',
  sessionMinutes: 480,
  logRetentionDays: 30,
  allowEmailOtp: true,
  allowPortalLogin: true,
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
  const [policies, groups, settings] = await Promise.all([
    app.policyIds.length
      ? sql('SELECT * FROM public.zt_policies WHERE user_id = $1 AND id = ANY($2::uuid[])', [app.userId, app.policyIds])
      : Promise.resolve([] as Row[]),
    sql('SELECT * FROM public.zt_groups WHERE user_id = $1', [app.userId]),
    loadSettings(app.userId),
  ]);
  const byId = new Map(policies.map((r) => [String(r.id), mapPolicy(r)]));
  return {
    policies: app.policyIds.map((id) => byId.get(id)).filter((p): p is Policy => Boolean(p)),
    groups: groups.map(mapGroup),
    settings,
  };
}

export async function loadDesk(userId: string) {
  const settings = await loadSettings(userId);
  await sql(`DELETE FROM public.zt_events WHERE user_id = $1 AND created_at < now() - ($2 || ' days')::interval`, [
    userId,
    String(settings.logRetentionDays),
  ]);
  const [apps, policies, groups, tokens, rules, sessions, events, stats, tunnels] = await Promise.all([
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
  ]);
  return {
    settings,
    apps: apps.map(mapApp),
    policies: policies.map(mapPolicy),
    groups: groups.map(mapGroup),
    tokens: tokens.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      clientId: String(r.client_id),
      expiresAt: iso(r.expires_at),
      lastUsedAt: iso(r.last_used_at),
      revoked: r.revoked === true,
      createdAt: iso(r.created_at),
    })),
    rules: rules.map(mapRule),
    sessions: sessions.map((r) => ({
      id: String(r.id),
      appId: String(r.app_id),
      email: String(r.email),
      method: String(r.method),
      ip: String(r.ip || ''),
      userAgent: String(r.user_agent || ''),
      expiresAt: iso(r.expires_at),
      lastSeenAt: iso(r.last_seen_at),
      createdAt: iso(r.created_at),
    })),
    events: events.map((r) => ({
      id: String(r.id),
      appId: r.app_id ? String(r.app_id) : null,
      tunnelId: r.tunnel_id ? String(r.tunnel_id) : null,
      kind: String(r.kind),
      outcome: String(r.outcome),
      actor: String(r.actor || ''),
      ip: String(r.ip || ''),
      detail: String(r.detail || ''),
      createdAt: iso(r.created_at),
    })),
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
