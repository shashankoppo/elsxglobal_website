/**
 * Staff desk access — derived from app_metadata roles + ADMIN_NAV.
 * UI filtering is convenience only. API actions still enforce canPerformAdminAction.
 */

import { ADMIN_NAV, type AdminNavItem, type AdminNavSection } from '@/lib/admin/nav';
import { catalogAdminNavId, catalogKindsForAdmin } from '@/lib/admin/catalogDesk';
import {
  hasAdminPermission,
  permissionsForRole,
  type AdminPermission,
  type AdminRole,
} from '@/lib/billing/adminPrivilege';

export const STAFF_ROLES: readonly Exclude<AdminRole, 'none'>[] = [
  'master',
  'billing_admin',
  'support_admin',
  'ops_admin',
  'readonly_admin',
] as const;

export const STAFF_ROLE_LABELS: Record<Exclude<AdminRole, 'none'>, string> = {
  master: 'Master',
  billing_admin: 'Billing',
  support_admin: 'Support',
  ops_admin: 'Operations',
  readonly_admin: 'Read only',
};

export const STAFF_ROLE_SUMMARIES: Record<Exclude<AdminRole, 'none'>, string> = {
  master: 'Full control plane, including staff assignment, payment secrets, and dual-control approvals.',
  billing_admin: 'Orders, invoices, refunds, coupons, GST export, and payment settings.',
  support_admin: 'Tickets, customer read, password reset, and operational mail to customers.',
  ops_admin: 'Services, nodes, provisioning, cloud inventory, and diagnostics.',
  readonly_admin: 'Read dashboards, inventory, exports, and the mail log. No writes.',
};

export const PERMISSION_LABELS: Record<AdminPermission, string> = {
  'admin.access': 'Open staff console',
  'admin.read': 'Read operational records',
  'admin.stats': 'See live counts',
  'admin.orders.read': 'Read orders and invoices',
  'admin.orders.write': 'Approve and update orders',
  'admin.refund': 'Record exceptional refunds',
  'admin.invoices.write': 'Repair invoices, partners, quotes, retainers',
  'admin.payment_settings': 'Payment keys and webhooks',
  'admin.tickets.read': 'Read support tickets',
  'admin.tickets.write': 'Reply to tickets and send staff mail',
  'admin.users.read': 'Read customers and staff roster',
  'admin.users.write': 'Assign staff roles and org IAM',
  'admin.superuser': 'Master super-user: escalate roles, access rates, and identity',
  'admin.users.identity': 'Master-only customer onboarding and identity correction',
  'admin.users.suspend': 'Suspend accounts and force logout',
  'admin.users.reset': 'Send password reset',
  'admin.plans.write': 'Edit catalog plans and listings',
  'admin.coupons.write': 'Edit coupon codes',
  'admin.services.write': 'Update provisioned services',
  'admin.cloud.write': 'Change cloud inventory records',
  'admin.nodes.write': 'Edit hypervisors and node keys',
  'admin.provision': 'Deliver credentials and provision',
  'admin.diagnostics': 'Run collectors, drain jobs, terminal',
  'admin.site_settings': 'Site, SMTP, and mail queue controls',
  'admin.integrations': 'Third-party connection values',
  'admin.approvals': 'Dual-control approval queue',
  'admin.activity': 'Staff activity log',
  'admin.export': 'GST and order exports',
};

export const ALL_ADMIN_PERMISSIONS = Object.keys(PERMISSION_LABELS) as AdminPermission[];

/** Minimum permission required to see a desk. Writes still go through the API guard. */
export const NAV_PERMISSION: Record<string, AdminPermission> = {
  overview: 'admin.stats',
  'daily-ops': 'admin.read',
  apps: 'admin.site_settings',
  sync: 'admin.plans.write',
  referrals: 'admin.read',
  backend: 'admin.read',
  orders: 'admin.orders.read',
  services: 'admin.read',
  'hosting-power': 'admin.read',
  domains: 'admin.orders.read',
  'approval-queue': 'admin.approvals',
  actions: 'admin.approvals',
  orchestration: 'admin.read',
  connectors: 'admin.read',
  sops: 'admin.read',
  terminal: 'admin.diagnostics',
  workers: 'admin.read',
  pages: 'admin.read',
  containers: 'admin.read',
  tunnels: 'admin.read',
  cdn: 'admin.read',
  waf: 'admin.read',
  onion: 'admin.read',
  storage: 'admin.read',
  databases: 'admin.read',
  kv: 'admin.read',
  queues: 'admin.read',
  dns: 'admin.read',
  'dns-records': 'admin.read',
  subdomains: 'admin.read',
  'ai-governance': 'admin.read',
  security: 'admin.read',
  catalog: 'admin.read',
  cloud: 'admin.read',
  plans: 'admin.read',
  addons: 'admin.read',
  coupons: 'admin.read',
  analytics: 'admin.read',
  vdr: 'admin.read',
  'deal-rooms': 'admin.read',
  licenses: 'admin.read',
  users: 'admin.users.read',
  onboarding: 'admin.users.identity',
  staff: 'admin.users.read',
  access: 'admin.access',
  lifecycle: 'admin.users.read',
  iam: 'admin.users.read',
  tickets: 'admin.tickets.read',
  macros: 'admin.tickets.read',
  invoices: 'admin.orders.read',
  'credit-notes': 'admin.orders.read',
  billing: 'admin.export',
  usage: 'admin.invoices.write',
  partners: 'admin.read',
  brand: 'admin.read',
  quotes: 'admin.invoices.write',
  marketplace: 'admin.read',
  opensource: 'admin.read',
  retainers: 'admin.invoices.write',
  payments: 'admin.orders.read',
  leads: 'admin.read',
  activity: 'admin.activity',
  logs: 'admin.activity',
  notifications: 'admin.access',
  models: 'admin.read',
  allocations: 'admin.read',
  automation: 'admin.read',
  ops: 'admin.read',
  emails: 'admin.read',
  'settings-payment': 'admin.payment_settings',
  'settings-provisioning': 'admin.provision',
  'settings-integrations': 'admin.integrations',
  'settings-nodes': 'admin.read',
  'settings-site': 'admin.site_settings',
  'settings-platform': 'admin.site_settings',
  'settings-access': 'admin.superuser',
  ...Object.fromEntries(catalogKindsForAdmin().map((kind) => [catalogAdminNavId(kind), 'admin.read' as AdminPermission])),
};

export function staffRoleLabel(role: AdminRole): string {
  if (role === 'none') return 'No staff role';
  return STAFF_ROLE_LABELS[role];
}

export function resolveAdminNavId(navId: string): string {
  if (NAV_PERMISSION[navId]) return navId;
  const catalogId = catalogAdminNavId(navId);
  if (NAV_PERMISSION[catalogId]) return catalogId;
  return navId;
}

export function canAccessNavItem(role: AdminRole, navId: string): boolean {
  if (role === 'none') return false;
  if (role === 'master') return true;
  const required = NAV_PERMISSION[resolveAdminNavId(navId)] || 'admin.approvals';
  return hasAdminPermission(role, required);
}

export function filterAdminNav(role: AdminRole, sections: AdminNavSection[] = ADMIN_NAV): AdminNavSection[] {
  if (role === 'master') return sections;
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => canAccessNavItem(role, item.id)),
    }))
    .filter((section) => section.items.length > 0);
}

export function navItemForPath(pathname: string, sections: AdminNavSection[] = ADMIN_NAV): AdminNavItem | null {
  const clean = pathname.replace(/\/+$/, '') || '/admin';
  if (clean === '/admin') return sections.flatMap((s) => s.items).find((item) => item.id === 'overview') || null;
  const items = sections.flatMap((s) => s.items);
  const exact = items.find((item) => item.href.replace(/\/+$/, '') === clean);
  if (exact) return exact;
  return (
    items
      .filter((item) => {
        const href = item.href.replace(/\/+$/, '');
        return href !== '/admin' && (clean === href || clean.startsWith(`${href}/`));
      })
      .sort((a, b) => b.href.length - a.href.length)[0] || null
  );
}

export function canAccessAdminPath(role: AdminRole, pathname: string): boolean {
  if (pathname.includes('/login') || pathname.includes('/reset') || pathname.includes('/setup')) return true;
  if (role === 'master') return true;
  if (role === 'none') return false;
  const item = navItemForPath(pathname);
  if (!item) return hasAdminPermission(role, 'admin.access');
  return canAccessNavItem(role, item.id);
}

export function permissionMatrix(): Array<{
  permission: AdminPermission;
  label: string;
  roles: Record<Exclude<AdminRole, 'none'>, boolean>;
}> {
  return ALL_ADMIN_PERMISSIONS.map((permission) => ({
    permission,
    label: PERMISSION_LABELS[permission],
    roles: {
      master: permissionsForRole('master').has(permission),
      billing_admin: permissionsForRole('billing_admin').has(permission),
      support_admin: permissionsForRole('support_admin').has(permission),
      ops_admin: permissionsForRole('ops_admin').has(permission),
      readonly_admin: permissionsForRole('readonly_admin').has(permission),
    },
  }));
}
