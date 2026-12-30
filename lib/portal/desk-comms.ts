import { CATALOG_SERVICES, catalogServiceById, type CatalogService } from '@/lib/portal/service-catalog';
import { ENTERPRISE_DESKS } from '@/lib/portal/enterprise';
import { deskChannel, deskIdForPath } from '@/lib/sync/channels';

export type DeskCommsApi = {
  mode: 'catalog' | 'dedicated' | 'page';
  list: string;
  create: string;
  action: string;
  remove: string;
};

export type DeskHttpCall = {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  purpose: string;
  body?: string;
};

export type DeskCommsMode = 'catalog' | 'dedicated' | 'account' | 'enterprise' | 'hub';

export type DeskCommsPlan = {
  id: string;
  label: string;
  href: string;
  group: CatalogService['group'];
  mode: DeskCommsMode;
  fetch: DeskHttpCall[];
  send: DeskHttpCall[];
  subscribe: string[];
  prefetch: string[];
  state: string;
  api: DeskCommsApi;
  modularApi: string | null;
  createKind: string | null;
  writable: boolean;
  honesty: string;
};

const DEDICATED_API: Record<string, { session: string; modular: string | null; channel: string }> = {
  dns: { session: '/api/cloud/dns', modular: '/api/v1/dns', channel: 'cloud.dns' },
  workers: { session: '/api/cloud/workers', modular: '/api/v1/workers', channel: 'cloud.workers' },
  pages: { session: '/api/cloud/pages', modular: '/api/v1/pages', channel: 'cloud.pages' },
  queues: { session: '/api/cloud/queues', modular: '/api/v1/queues', channel: 'cloud.queues' },
  containers: { session: '/api/cloud/containers', modular: '/api/v1/containers', channel: 'cloud.containers' },
  'ai-gateway': { session: '/api/cloud/ai-gateway', modular: '/api/v1/ai/chat/completions', channel: 'cloud.ai' },
  'object-storage': { session: '/api/cloud/storage', modular: '/api/v1/storage', channel: 'cloud.storage' },
  kv: { session: '/api/cloud/kv', modular: '/api/v1/kv', channel: 'cloud.kv' },
  'managed-sql': { session: '/api/cloud/managed-db', modular: null, channel: 'cloud.database' },
  tunnels: { session: '/api/cloud/tunnel', modular: '/api/v1/tunnel', channel: 'cloud.tunnels' },
  connectors: { session: '/api/cloud/tunnel', modular: '/api/v1/tunnel', channel: 'cloud.tunnels' },
  waf: { session: '/api/cloud/waf', modular: null, channel: 'cloud.waf' },
  cache: { session: '/api/cloud/cdn', modular: null, channel: 'cloud.cdn' },
  'domain-list': { session: '/api/portal/domains', modular: '/api/v1/domains', channel: 'portal.domains' },
};

type AccountSpec = {
  mode?: DeskCommsMode;
  list: string;
  create?: string;
  action?: string;
  remove?: string;
  fetch: DeskHttpCall[];
  send: DeskHttpCall[];
  subscribe: string[];
  prefetch: string[];
  modularApi?: string | null;
  writable: boolean;
  honesty: string;
  state?: string;
};

const ACCOUNT: Record<string, AccountSpec> = {
  overview: {
    list: '/api/portal/purchases',
    fetch: [
      { method: 'GET', path: '/api/portal/purchases', purpose: 'Paid services, invoices, and open orders' },
      { method: 'GET', path: '/api/portal/support', purpose: 'Open tickets for the account home' },
    ],
    send: [],
    subscribe: ['portal.catalog', 'billing.order', 'ops.ticket'],
    prefetch: ['/api/portal/purchases', '/api/portal/support'],
    writable: false,
    honesty: 'Account home reads purchases and tickets. /portal redirects to /portal/dashboard.',
  },
  console: {
    list: '/api/portal/console',
    fetch: [{ method: 'GET', path: '/api/portal/console', purpose: 'Operations inventory, desks, invoices, tickets' }],
    send: [],
    subscribe: ['portal.catalog'],
    prefetch: ['/api/portal/console'],
    writable: false,
    honesty: 'Console is a read of account inventory. Writes stay on the owning desk.',
  },
  services: {
    list: '/api/portal/purchases',
    create: '/api/cloud/vps',
    action: '/api/portal/server-action',
    remove: '/api/cloud/vps',
    fetch: [
      { method: 'GET', path: '/api/portal/purchases', purpose: 'Purchased hosting and cloud services' },
      { method: 'GET', path: '/api/cloud/vps', purpose: 'VPS runtime rows when a server is attached' },
      { method: 'GET', path: '/api/portal/services/:id', purpose: 'One service detail' },
    ],
    send: [
      { method: 'POST', path: '/api/cloud/vps', purpose: 'Power or rebuild a VPS', body: '{ id, action }' },
      { method: 'POST', path: '/api/portal/server-action', purpose: 'Panel and mailbox actions', body: '{ action, serviceId }' },
    ],
    subscribe: ['cloud.vps', 'portal.catalog'],
    prefetch: ['/api/portal/purchases', '/api/cloud/vps'],
    writable: true,
    honesty: 'Service actions run only when the attached panel or hypervisor accepts them.',
  },
  'email-routing': {
    list: '/api/portal/email',
    action: '/api/portal/server-action',
    fetch: [{ method: 'GET', path: '/api/portal/email', purpose: 'Mail services and mailboxes' }],
    send: [{ method: 'POST', path: '/api/portal/server-action', purpose: 'Create or update a mailbox', body: '{ action, serviceId, localPart }' }],
    subscribe: ['portal.email'],
    prefetch: ['/api/portal/email'],
    writable: true,
    honesty: 'Mailbox writes go through the hosting panel action path.',
  },
  'email-service': {
    list: '/api/portal/email',
    action: '/api/portal/server-action',
    fetch: [
      { method: 'GET', path: '/api/portal/email', purpose: 'Mail services and mailboxes' },
      { method: 'GET', path: '/api/portal/email-sends', purpose: 'Outbox and email_log send records for this account' },
    ],
    send: [{ method: 'POST', path: '/api/portal/server-action', purpose: 'Mailbox send-side actions', body: '{ action, serviceId }' }],
    subscribe: ['portal.email'],
    prefetch: ['/api/portal/email', '/api/portal/email-sends'],
    writable: true,
    honesty: 'Mailbox inventory stays on /api/portal/email. Send history reads mail_outbox and email_log.',
  },
  recent: {
    list: '/api/sync/recent',
    fetch: [{ method: 'GET', path: '/api/sync/recent', purpose: 'Latest desk writes and account events' }],
    send: [],
    subscribe: ['portal.catalog'],
    prefetch: ['/api/sync/recent'],
    writable: false,
    honesty: 'Recent is an event read. Empty stays empty until a desk writes.',
  },
  'obs-overview': {
    mode: 'hub',
    list: '/api/portal/notifications',
    fetch: [
      { method: 'GET', path: '/api/portal/notifications', purpose: 'Alert delivery state for the observability hub' },
      { method: 'GET', path: '/api/portal/usage/explorer?days=30', purpose: 'Usage strip for the hub' },
    ],
    send: [],
    subscribe: ['portal.catalog'],
    prefetch: ['/api/portal/notifications', '/api/v1/analytics/sites', '/api/portal/usage/explorer?days=30'],
    writable: false,
    honesty: 'Observability hub is navigation plus live alert and usage reads.',
  },
  analytics: {
    list: '/api/v1/analytics/sites',
    create: '/api/v1/analytics/sites',
    action: '/api/v1/analytics/query',
    remove: '/api/v1/analytics/sites',
    fetch: [
      { method: 'GET', path: '/api/v1/analytics/sites', purpose: 'Analytics sites on this account' },
      { method: 'GET', path: '/api/v1/analytics/query', purpose: 'Pageviews for the selected site' },
    ],
    send: [
      { method: 'POST', path: '/api/v1/analytics/sites', purpose: 'Create a site', body: '{ name, domain }' },
      { method: 'DELETE', path: '/api/v1/analytics/sites?id=', purpose: 'Delete a site' },
    ],
    subscribe: ['portal.catalog'],
    prefetch: ['/api/v1/analytics/sites'],
    modularApi: '/api/v1/analytics/sites',
    writable: true,
    honesty: 'Analytics opens after the analytics entitlement is on the account.',
  },
  alerts: {
    list: '/api/portal/notifications',
    action: '/api/portal/notifications',
    fetch: [
      { method: 'GET', path: '/api/portal/notifications', purpose: 'Notification inbox' },
      { method: 'GET', path: '/api/portal/notification-preferences', purpose: 'Delivery preferences' },
      { method: 'GET', path: '/api/portal/push', purpose: 'Web push configuration' },
    ],
    send: [
      { method: 'PATCH', path: '/api/portal/notifications', purpose: 'Mark read', body: '{ id } or { all: true }' },
      { method: 'POST', path: '/api/portal/notification-preferences', purpose: 'Save preferences' },
      { method: 'POST', path: '/api/portal/push', purpose: 'Save push subscription' },
    ],
    subscribe: ['portal.catalog', 'ops.ticket'],
    prefetch: ['/api/portal/notifications', '/api/portal/notification-preferences'],
    writable: true,
    honesty: 'Alerts are account notifications, not a separate metrics pipeline.',
  },
  usage: {
    list: '/api/portal/usage/explorer?days=30',
    fetch: [{ method: 'GET', path: '/api/portal/usage/explorer', purpose: 'Metered usage for the selected window' }],
    send: [],
    subscribe: ['portal.catalog'],
    prefetch: ['/api/portal/usage/explorer?days=30'],
    writable: false,
    honesty: 'Usage reads meter rows. Empty stays empty until a writer records usage.',
  },
  'zt-overview': {
    list: '/api/portal/zero-trust',
    create: '/api/portal/zero-trust',
    action: '/api/portal/zero-trust',
    fetch: [{ method: 'GET', path: '/api/portal/zero-trust', purpose: 'Access apps, policies, and identity providers' }],
    send: [{ method: 'POST', path: '/api/portal/zero-trust', purpose: 'Create or change Access records', body: '{ action, ...payload }' }],
    subscribe: ['portal.zero_trust'],
    prefetch: ['/api/portal/zero-trust', '/api/cloud/tunnel', '/api/cloud/waf'],
    writable: true,
    honesty: 'Zero Trust uses the account Access desk. Isolate fleets are not attached.',
  },
  access: {
    list: '/api/portal/zero-trust',
    create: '/api/portal/zero-trust',
    action: '/api/portal/zero-trust',
    fetch: [{ method: 'GET', path: '/api/portal/zero-trust', purpose: 'Application access policies' }],
    send: [{ method: 'POST', path: '/api/portal/zero-trust', purpose: 'Save an Access app or policy', body: '{ action, ...payload }' }],
    subscribe: ['portal.zero_trust'],
    prefetch: ['/api/portal/zero-trust'],
    writable: true,
    honesty: 'Access shares the Zero Trust API.',
  },
  'integration-apps': {
    list: '/api/marketplace/installs',
    create: '/api/marketplace/installs',
    action: '/api/marketplace/installs',
    fetch: [
      { method: 'GET', path: '/api/marketplace/installs', purpose: 'Enabled modules on this account' },
      { method: 'GET', path: '/api/marketplace/listings', purpose: 'Module catalog' },
    ],
    send: [
      { method: 'POST', path: '/api/marketplace/installs', purpose: 'Enable a module', body: '{ slug }' },
      { method: 'POST', path: '/api/marketplace/installs', purpose: 'Disable a module', body: '{ slug, action: uninstall }' },
    ],
    subscribe: ['portal.catalog'],
    prefetch: ['/api/marketplace/installs'],
    writable: true,
    honesty: 'Enable module writes an entitlement. It does not download a package.',
  },
  'oss-stack': {
    list: '/api/opensource/catalog',
    fetch: [{ method: 'GET', path: '/api/opensource/catalog', purpose: 'Optional adapters and probe status' }],
    send: [],
    subscribe: ['portal.catalog'],
    prefetch: ['/api/opensource/catalog'],
    writable: false,
    honesty: 'Open-source stack reports adapter reachability. Unreachable stays unreachable.',
  },
  profile: {
    list: '/api/portal/profile',
    action: '/api/portal/profile',
    fetch: [
      { method: 'GET', path: '/api/portal/profile', purpose: 'Account profile' },
      { method: 'GET', path: '/api/portal/api-keys', purpose: 'API keys shown on the profile desk' },
    ],
    send: [{ method: 'PUT', path: '/api/portal/profile', purpose: 'Save profile fields', body: '{ display_name, phone, country, company, gstin }' }],
    subscribe: ['res.users'],
    prefetch: ['/api/portal/profile', '/api/portal/api-keys'],
    writable: true,
    honesty: 'Profile writes stay on the signed-in user.',
  },
  members: {
    list: '/api/portal/organizations',
    create: '/api/portal/organizations',
    action: '/api/portal/organizations',
    fetch: [{ method: 'GET', path: '/api/portal/organizations', purpose: 'Organizations, members, and invites' }],
    send: [{ method: 'POST', path: '/api/portal/organizations', purpose: 'Create org or change membership', body: '{ action, org_id, name }' }],
    subscribe: ['res.users'],
    prefetch: ['/api/portal/organizations'],
    writable: true,
    honesty: 'Members are organization seats on this account.',
  },
  'api-tokens': {
    list: '/api/portal/api-keys',
    create: '/api/portal/api-keys',
    action: '/api/portal/api-keys',
    remove: '/api/portal/api-keys',
    fetch: [{ method: 'GET', path: '/api/portal/api-keys', purpose: 'Account API keys' }],
    send: [
      { method: 'POST', path: '/api/portal/api-keys', purpose: 'Create a key', body: '{ name, scopes }' },
      { method: 'PATCH', path: '/api/portal/api-keys', purpose: 'Rotate a key and show the new secret once', body: '{ id, action: rotate }' },
      { method: 'DELETE', path: '/api/portal/api-keys?id=', purpose: 'Revoke a key' },
    ],
    subscribe: ['res.users'],
    prefetch: ['/api/portal/api-keys'],
    writable: true,
    honesty: 'API keys are shown once at create or rotate. Later reads omit the secret. Scopes are stored on the key.',
  },
  'access-settings': {
    list: '/api/iam/whoami',
    fetch: [{ method: 'GET', path: '/api/iam/whoami', purpose: 'Staff role, entity access, and PAM grants' }],
    send: [],
    subscribe: ['res.users'],
    prefetch: ['/api/iam/whoami'],
    writable: false,
    honesty: 'Staff rights come from app_metadata on the server identity record.',
  },
};

function binding(list: string, create: string, action: string, remove: string, mode: DeskCommsApi['mode']): DeskCommsApi {
  return { mode, list, create, action, remove };
}

function deskSubscribe(id: string, extra: string[] = []): string[] {
  const primary = deskChannel(id);
  return [primary, ...extra.filter((channel) => channel && channel !== primary)];
}

function hrefOf(href: string): string {
  return href.replace(/\/+$/, '') || '/portal';
}

function pathMatchesPlanHref(path: string, href: string): boolean {
  if (href === '/portal') {
    return path === '/portal' || path === '/portal/dashboard' || path.startsWith('/portal/dashboard/');
  }
  return path === href || path.startsWith(`${href}/`);
}

export function deskCommsForPath(pathname: string): DeskCommsPlan | null {
  const deskId = deskIdForPath(pathname);
  if (deskId) return deskCommsById(deskId);
  const path = pathname.replace(/\/+$/, '') || '/portal';
  const matches = allDeskComms()
    .filter((item) => pathMatchesPlanHref(path, hrefOf(item.href)))
    .sort((a, b) => hrefOf(b.href).length - hrefOf(a.href).length);
  return matches[0] || null;
}

function catalogPlan(service: CatalogService): DeskCommsPlan {
  const kind = service.inventoryKind || service.id;
  const list = `/api/portal/catalog?kind=${encodeURIComponent(kind)}`;
  return {
    id: service.id,
    label: service.label,
    href: service.href,
    group: service.group,
    mode: 'catalog',
    fetch: [{ method: 'GET', path: list, purpose: `List ${service.label} inventory rows` }],
    send: [
      { method: 'POST', path: '/api/portal/catalog', purpose: 'Create a record', body: `{ kind: '${kind}', name, environment, metadata }` },
      { method: 'POST', path: '/api/portal/catalog', purpose: 'Run a leaf action', body: `{ kind: '${kind}', id, action, payload }` },
      { method: 'DELETE', path: '/api/portal/catalog?id=', purpose: 'Delete a record' },
    ],
    subscribe: deskSubscribe(service.id),
    prefetch: [list, '/api/sync/prefetch'],
    state: 'CatalogDesk holds rows in React state, reloads on SSE, and applies optimistic create/delete.',
    api: binding(list, '/api/portal/catalog', '/api/portal/catalog', '/api/portal/catalog', 'catalog'),
    modularApi: null,
    createKind: kind,
    writable: true,
    honesty: 'Generic catalog store until a dedicated backend is attached. Empty stays empty.',
  };
}

const RUNTIME_CHANNEL: Record<string, string> = {
  workers: 'runtime.workers',
  pages: 'runtime.pages',
  'object-storage': 'runtime.storage',
  tunnels: 'runtime.tunnels',
  cache: 'runtime.cdn',
};

function dedicatedPlan(service: CatalogService): DeskCommsPlan {
  const spec = DEDICATED_API[service.id];
  const extra = [spec.channel, RUNTIME_CHANNEL[service.id]].filter((item): item is string => Boolean(item));
  return {
    id: service.id,
    label: service.label,
    href: service.href,
    group: service.group,
    mode: 'dedicated',
    fetch: [
      { method: 'GET', path: spec.session, purpose: `List ${service.label}` },
      { method: 'GET', path: `${spec.session}?id=`, purpose: `Read one ${service.label} record` },
    ],
    send: [
      { method: 'POST', path: spec.session, purpose: `Create or act on ${service.label}`, body: '{ name, ...desk fields } or { id, action }' },
      { method: 'DELETE', path: `${spec.session}?id=`, purpose: `Delete a ${service.label} record` },
    ],
    subscribe: deskSubscribe(service.id, extra),
    prefetch: [spec.session],
    state: 'Overview console keeps product state. Leaf pages use product editors and reload on SSE.',
    api: binding(spec.session, spec.session, spec.session, spec.session, 'dedicated'),
    modularApi: spec.modular,
    createKind: null,
    writable: true,
    honesty:
      spec.modular
        ? `Portal session binds ${spec.session}. API-key clients use ${spec.modular}.`
        : `Portal session binds ${spec.session}. No /api/v1 module is attached for this desk.`,
  };
}

function enterprisePlan(service: CatalogService): DeskCommsPlan {
  const desk = ENTERPRISE_DESKS.find((item) => item.id === service.id);
  const kind = desk?.kind || 'config';
  const list = `/api/portal/enterprise?kind=${encodeURIComponent(kind)}`;
  return {
    id: service.id,
    label: service.label,
    href: service.href,
    group: service.group,
    mode: 'enterprise',
    fetch: [
      { method: 'GET', path: '/api/portal/enterprise', purpose: 'Enterprise entitlement gate' },
      { method: 'GET', path: list, purpose: `Load ${service.label}` },
    ],
    send: [
      { method: 'POST', path: '/api/portal/enterprise', purpose: 'Create an enterprise record', body: `{ kind: '${kind}', name }` },
      { method: 'DELETE', path: '/api/portal/enterprise?id=', purpose: 'Delete an enterprise record' },
    ],
    subscribe: deskSubscribe(service.id, ['portal.catalog', 'ops.ticket']),
    prefetch: ['/api/portal/enterprise', list],
    state: 'EnterpriseDesk holds gate, records, tickets, and events. SSE reloads the desk.',
    api: binding(list, '/api/portal/enterprise', '/api/portal/enterprise', '/api/portal/enterprise', 'page'),
    modularApi: null,
    createKind: kind,
    writable: kind !== 'sla',
    honesty: 'Enterprise desks open after an enterprise-tier plan is on this account.',
  };
}

function accountPlan(service: CatalogService, spec: AccountSpec): DeskCommsPlan {
  const create = spec.create || spec.list;
  const action = spec.action || spec.list;
  const remove = spec.remove || spec.list;
  return {
    id: service.id,
    label: service.label,
    href: service.href,
    group: service.group,
    mode: spec.mode || 'account',
    fetch: spec.fetch,
    send: spec.send,
    subscribe: deskSubscribe(service.id, spec.subscribe),
    prefetch: spec.prefetch,
    state: spec.state || 'The overview page keeps product state. Leaf pages use product editors and reload on SSE.',
    api: binding(spec.list, create, action, remove, 'page'),
    modularApi: spec.modularApi ?? null,
    createKind: null,
    writable: spec.writable,
    honesty: spec.honesty,
  };
}

export function deskComms(service: CatalogService): DeskCommsPlan {
  if (service.inventoryKind) return catalogPlan(service);
  if (DEDICATED_API[service.id]) return dedicatedPlan(service);
  if (service.enterpriseOnly) return enterprisePlan(service);
  const account = ACCOUNT[service.id];
  if (account) return accountPlan(service, account);
  return catalogPlan({ ...service, inventoryKind: service.id });
}

export function deskCommsById(id: string): DeskCommsPlan | null {
  const service = catalogServiceById(id);
  return service ? deskComms(service) : null;
}

export function deskCommsByHref(href: string): DeskCommsPlan | null {
  const path = href.replace(/\/+$/, '') || '/portal';
  const service = CATALOG_SERVICES.find((item) => item.href.replace(/\/+$/, '') === path);
  return service ? deskComms(service) : null;
}

export function allDeskComms(): DeskCommsPlan[] {
  return CATALOG_SERVICES.map(deskComms);
}

export function deskCreateBody(
  plan: DeskCommsPlan,
  input: { name: string; environment: string; metadata: Record<string, string> }
): Record<string, unknown> {
  if (plan.mode === 'catalog' && plan.createKind) {
    return { kind: plan.createKind, name: input.name, environment: input.environment || null, metadata: input.metadata };
  }
  if (plan.mode === 'enterprise' && plan.createKind) {
    return { kind: plan.createKind, name: input.name, payload: input.metadata };
  }
  if (plan.id === 'analytics') {
    return { name: input.name, domain: input.metadata.hostname || input.metadata.domain || input.name };
  }
  if (plan.id === 'integration-apps') {
    return { slug: input.name };
  }
  if (plan.id === 'members') {
    return { action: 'create', name: input.name };
  }
  if (plan.id === 'api-tokens') {
    return { name: input.name, scopes: input.metadata.scopes ? input.metadata.scopes.split(',').map((item) => item.trim()) : ['read'] };
  }
  if (plan.id === 'zt-overview' || plan.id === 'access') {
    return {
      action: 'save_app',
      name: input.name,
      kind: 'web',
      publicUrl: input.metadata.hostname ? `https://${input.metadata.hostname}` : undefined,
      originUrl: input.metadata.origin || input.metadata.hostname,
    };
  }
  if (plan.id === 'domain-list') {
    return { action: 'register', domain: input.metadata.hostname || input.name };
  }
  return { name: input.name, environment: input.environment, metadata: input.metadata };
}

export function deskActionBody(
  plan: DeskCommsPlan,
  rowId: string,
  action: string,
  payload?: Record<string, string>
): Record<string, unknown> {
  if (plan.mode === 'catalog' && plan.createKind) {
    return { kind: plan.createKind, id: rowId, action, payload };
  }
  if (plan.mode === 'enterprise' && plan.createKind) {
    return { kind: plan.createKind, id: rowId, action, payload };
  }
  if (plan.id === 'alerts') return { id: rowId };
  if (plan.id === 'integration-apps') return { slug: rowId, action: action === 'disable' ? 'uninstall' : action };
  if (plan.id === 'members') return { action, org_id: rowId, ...(payload || {}) };
  if (plan.id === 'zt-overview' || plan.id === 'access') return { action, id: rowId, ...(payload || {}) };
  if (plan.id === 'email-routing' || plan.id === 'email-service' || plan.id === 'services') {
    return { action, serviceId: rowId, ...(payload || {}) };
  }
  return { id: rowId, action, payload };
}

export function channelForDeskPath(pathname: string): string | null {
  const plan = deskCommsForPath(pathname);
  return plan?.subscribe[0] || null;
}

export function prefetchForDeskPath(pathname: string): string[] | null {
  const plan = deskCommsForPath(pathname);
  return plan ? plan.prefetch : null;
}
