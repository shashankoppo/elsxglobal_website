/** Application and organisation settings for Zero Trust. Client-safe. */

import { cleanDomains, cleanEmails, cleanIds, cleanIps, list } from './policy';

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const bool = (v: unknown, fallback = false) => (typeof v === 'boolean' ? v : fallback);
const int = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return v !== undefined && v !== null && v !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback);

export function cleanHttpsUrl(value: unknown): string {
  const raw = str(value, 500);
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    return url.toString();
  } catch {
    return '';
  }
}

export const WAF_MODES = ['off', 'log', 'block'] as const;
export const DLP_MODES = ['off', 'log', 'redact', 'block'] as const;
export const DLP_KINDS = ['card', 'private_key', 'cloud_key', 'aadhaar', 'pan'] as const;

export type AppConfig = {
  description: string;
  category: string;
  idpIds: string[];
  allowOtp: boolean;
  allowPortal: boolean;
  autoRedirect: boolean;
  idleMinutes: number;
  bindIp: boolean;
  bindAgent: boolean;
  maxSessions: number;
  sameSite: 'Lax' | 'Strict';
  publicPaths: string[];
  corsOrigins: string[];
  securityHeaders: boolean;
  waf: (typeof WAF_MODES)[number];
  dlp: (typeof DLP_MODES)[number];
  dlpKinds: string[];
  requestHeaders: Record<string, string>;
  hostHeader: string;
  maxBodyMb: number;
  timeoutSeconds: number;
  maintenance: boolean;
  maintenanceMessage: string;
  accessLog: boolean;
  redirectUris: string[];
};

function parseHeaders(v: unknown): Record<string, string> {
  const entries: Array<[string, string]> = typeof v === 'string'
    ? v.split('\n').map((line) => {
        const i = line.indexOf(':');
        return i > 0 ? [line.slice(0, i), line.slice(i + 1)] : ['', ''];
      })
    : Object.entries(obj(v)).map(([k, val]) => [k, String(val ?? '')]);
  const out: Record<string, string> = {};
  for (const [k, val] of entries.slice(0, 20)) {
    const key = k.trim().toLowerCase();
    const value = val.trim();
    if (!/^[a-z0-9-]{1,64}$/.test(key) || /^(host|cookie|content-length|transfer-encoding|connection|upgrade|x-vh-)/.test(key)) continue;
    if (!value || /[\r\n]/.test(value) || value.length > 500) continue;
    out[key] = value;
  }
  return out;
}

function cleanOriginOnly(v: string): string {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.origin : '';
  } catch {
    return '';
  }
}

export function cleanRedirectUri(v: string): string {
  try {
    const u = new URL(v);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if ((u.protocol !== 'https:' && !(local && u.protocol === 'http:')) || u.hash || u.username) return '';
    return u.toString();
  } catch {
    return '';
  }
}

export function parseAppConfig(input: unknown): AppConfig {
  const c = obj(input);
  const host = str(c.hostHeader, 253).toLowerCase();
  return {
    description: str(c.description, 240),
    category: str(c.category, 40),
    idpIds: cleanIds(c.idpIds),
    allowOtp: bool(c.allowOtp, true),
    allowPortal: bool(c.allowPortal, true),
    autoRedirect: bool(c.autoRedirect),
    idleMinutes: int(c.idleMinutes, 0, 43200, 0),
    bindIp: bool(c.bindIp),
    bindAgent: bool(c.bindAgent),
    maxSessions: int(c.maxSessions, 0, 100, 0),
    sameSite: oneOf(c.sameSite, ['Lax', 'Strict'] as const, 'Lax'),
    publicPaths: list(c.publicPaths, 30).filter((p) => p.startsWith('/') && p.length > 1 && p.length <= 200),
    corsOrigins: list(c.corsOrigins, 20).map(cleanOriginOnly).filter(Boolean),
    securityHeaders: bool(c.securityHeaders, true),
    waf: oneOf(c.waf, WAF_MODES, 'off'),
    dlp: oneOf(c.dlp, DLP_MODES, 'off'),
    dlpKinds: c.dlpKinds === undefined ? ['card', 'private_key', 'cloud_key'] : list(c.dlpKinds).filter((k) => (DLP_KINDS as readonly string[]).includes(k)),
    requestHeaders: parseHeaders(c.requestHeaders),
    hostHeader: /^[a-z0-9.-]+(:\d{1,5})?$/.test(host) ? host : '',
    maxBodyMb: int(c.maxBodyMb, 0, 10240, 0),
    timeoutSeconds: int(c.timeoutSeconds, 0, 3600, 0),
    maintenance: bool(c.maintenance),
    maintenanceMessage: str(c.maintenanceMessage, 240),
    accessLog: bool(c.accessLog),
    redirectUris: list(c.redirectUris, 10).map(cleanRedirectUri).filter(Boolean),
  };
}

export type OrgConfig = {
  lockdown: boolean;
  blockedEmails: string[];
  blockedDomains: string[];
  blockedIps: string[];
  blockedLists: string[];
  lockoutThreshold: number;
  lockoutMinutes: number;
  deviceApproval: 'manual' | 'auto';
  notifyNewDevice: boolean;
  notifyRequests: boolean;
  notifyEmail: string;
  webhookUrl: string;
  webhookKinds: string[];
  webhookSecret: string;
  brandColor: string;
  brandLogo: string;
  loginMessage: string;
  supportUrl: string;
  launcher: boolean;
};

export const EVENT_KINDS = ['login', 'request', 'traffic', 'security', 'device', 'approval', 'config', 'tunnel'] as const;

export function parseOrgConfig(input: unknown): OrgConfig {
  const c = obj(input);
  const color = str(c.brandColor, 7);
  return {
    lockdown: bool(c.lockdown),
    blockedEmails: cleanEmails(c.blockedEmails),
    blockedDomains: cleanDomains(c.blockedDomains),
    blockedIps: cleanIps(c.blockedIps),
    blockedLists: cleanIds(c.blockedLists),
    lockoutThreshold: int(c.lockoutThreshold, 0, 1000, 0),
    lockoutMinutes: int(c.lockoutMinutes, 1, 1440, 15),
    deviceApproval: oneOf(c.deviceApproval, ['manual', 'auto'] as const, 'manual'),
    notifyNewDevice: bool(c.notifyNewDevice),
    notifyRequests: bool(c.notifyRequests, true),
    notifyEmail: cleanEmails([c.notifyEmail])[0] || '',
    webhookUrl: cleanHttpsUrl(c.webhookUrl),
    webhookKinds: c.webhookKinds === undefined ? ['login', 'request', 'security', 'approval', 'config'] : list(c.webhookKinds).filter((k) => (EVENT_KINDS as readonly string[]).includes(k)),
    webhookSecret: str(c.webhookSecret, 400),
    brandColor: /^#[0-9a-f]{6}$/i.test(color) ? color : '',
    brandLogo: cleanHttpsUrl(c.brandLogo),
    loginMessage: str(c.loginMessage, 240),
    supportUrl: cleanHttpsUrl(c.supportUrl),
    launcher: bool(c.launcher, true),
  };
}

export const IDP_PROVIDERS = [
  { id: 'google', label: 'accounts.google.com', issuer: 'https://accounts.google.com', hint: 'Create a web OAuth client and paste the client ID and secret.' },
  { id: 'entra', label: 'login.microsoftonline.com', issuer: 'https://login.microsoftonline.com/TENANT_ID/v2.0', hint: 'Register a web app and replace TENANT_ID with your directory ID.' },
  { id: 'okta', label: 'Organization OIDC (*.okta.com)', issuer: 'https://YOUR_ORG.okta.com', hint: 'Create an OIDC web app and replace YOUR_ORG with your tenant host.' },
  { id: 'auth0', label: 'Tenant OIDC (*.auth0.com)', issuer: 'https://YOUR_TENANT.auth0.com', hint: 'Create a regular web application and replace YOUR_TENANT with your tenant host.' },
  { id: 'keycloak', label: 'Realm OIDC', issuer: 'https://sso.example.com/realms/REALM', hint: 'Create a confidential OpenID Connect client in your realm.' },
  { id: 'github', label: 'github.com', issuer: 'https://github.com', hint: 'Create an OAuth app and paste the client ID and secret.' },
  { id: 'oidc', label: 'Generic OpenID Connect', issuer: '', hint: 'Any provider that publishes /.well-known/openid-configuration.' },
] as const;
