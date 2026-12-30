/**
 * Admin privilege checks — app_metadata ONLY (AGENTS.md 2.2).
 * Pure helpers safe to unit-test without Next.js runtime.
 *
 * Multi-role RBAC (A-01):
 *   master / superadmin / admin  → full control plane
 *   billing_admin                → orders, invoices, refunds, payment settings
 *   support_admin                → tickets, customer 360 read, password reset
 *   ops_admin                    → nodes, provisioning, cloud resources, diagnostics
 *   readonly_admin               → read-only dashboards / exports
 *
 * Privilege source remains GoTrue app_metadata (server-set). user_metadata is NEVER trusted.
 */

export type AdminRole =
  | 'master'
  | 'billing_admin'
  | 'support_admin'
  | 'ops_admin'
  | 'readonly_admin'
  | 'none';

/** Capability keys used by admin API action guards. */
export type AdminPermission =
  | 'admin.access'
  | 'admin.read'
  | 'admin.stats'
  | 'admin.orders.read'
  | 'admin.orders.write'
  | 'admin.refund'
  | 'admin.invoices.write'
  | 'admin.payment_settings'
  | 'admin.tickets.read'
  | 'admin.tickets.write'
  | 'admin.users.read'
  | 'admin.users.write'
  | 'admin.users.identity'
  | 'admin.users.suspend'
  | 'admin.users.reset'
  | 'admin.plans.write'
  | 'admin.coupons.write'
  | 'admin.services.write'
  | 'admin.cloud.write'
  | 'admin.nodes.write'
  | 'admin.provision'
  | 'admin.diagnostics'
  | 'admin.site_settings'
  | 'admin.integrations'
  | 'admin.approvals'
  | 'admin.activity'
  | 'admin.export'
  | 'admin.superuser';

const MASTER_ROLES = new Set(['superadmin', 'admin', 'master_admin', 'master']);

const SCOPED_ROLE_ALIASES: Record<string, AdminRole> = {
  billing: 'billing_admin',
  billing_admin: 'billing_admin',
  support: 'support_admin',
  support_admin: 'support_admin',
  ops: 'ops_admin',
  ops_admin: 'ops_admin',
  readonly: 'readonly_admin',
  readonly_admin: 'readonly_admin',
  viewer: 'readonly_admin',
};

const ROLE_PERMISSIONS: Record<Exclude<AdminRole, 'none'>, ReadonlySet<AdminPermission>> = {
  master: new Set<AdminPermission>([
    'admin.access',
    'admin.read',
    'admin.stats',
    'admin.orders.read',
    'admin.orders.write',
    'admin.refund',
    'admin.invoices.write',
    'admin.payment_settings',
    'admin.tickets.read',
    'admin.tickets.write',
    'admin.users.read',
    'admin.users.write',
    'admin.users.identity',
    'admin.users.suspend',
    'admin.users.reset',
    'admin.plans.write',
    'admin.coupons.write',
    'admin.services.write',
    'admin.cloud.write',
    'admin.nodes.write',
    'admin.provision',
    'admin.diagnostics',
    'admin.site_settings',
    'admin.integrations',
    'admin.approvals',
    'admin.activity',
    'admin.export',
    'admin.superuser',
  ]),
  billing_admin: new Set<AdminPermission>([
    'admin.access',
    'admin.read',
    'admin.stats',
    'admin.orders.read',
    'admin.orders.write',
    'admin.refund',
    'admin.invoices.write',
    'admin.payment_settings',
    'admin.users.read',
    'admin.coupons.write',
    'admin.activity',
    'admin.export',
  ]),
  support_admin: new Set<AdminPermission>([
    'admin.access',
    'admin.read',
    'admin.stats',
    'admin.orders.read',
    'admin.tickets.read',
    'admin.tickets.write',
    'admin.users.read',
    'admin.users.reset',
    'admin.activity',
    'admin.export',
  ]),
  ops_admin: new Set<AdminPermission>([
    'admin.access',
    'admin.read',
    'admin.stats',
    'admin.orders.read',
    'admin.services.write',
    'admin.cloud.write',
    'admin.nodes.write',
    'admin.provision',
    'admin.diagnostics',
    'admin.activity',
    'admin.export',
  ]),
  readonly_admin: new Set<AdminPermission>([
    'admin.access',
    'admin.read',
    'admin.stats',
    'admin.orders.read',
    'admin.tickets.read',
    'admin.users.read',
    'admin.activity',
    'admin.export',
  ]),
};

/** Actions only the master / super-user tier may perform. Scoped roles cannot escalate. */
export const MASTER_ONLY_ACTIONS = new Set([
  'set-admin-role',
  'revoke-admin',
  'onboard-customer-user',
  'correct-customer-identity',
  'list-access-rates',
  'save-access-rate',
  'delete-access-rate',
  'create-allocation',
  'revoke-allocation',
  'override-allocation',
  'save-automation-rule',
  'delete-automation-rule',
  'bulk-suspend-users',
  'bulk-delete-orders',
]);

/** Map admin API `action` strings → required permission. Unlisted actions require master. */
export const ADMIN_ACTION_PERMISSIONS: Record<string, AdminPermission> = {
  stats: 'admin.stats',
  'get-orders': 'admin.orders.read',
  'order-detail': 'admin.orders.read',
  'get-tickets': 'admin.tickets.read',
  'get-ticket-replies': 'admin.tickets.read',
  'reply-ticket': 'admin.tickets.write',
  'update-ticket': 'admin.tickets.write',
  'get-invoices': 'admin.orders.read',
  'get-invoice-series': 'admin.orders.read',
  'save-invoice-series': 'admin.invoices.write',
  'invoice-detail': 'admin.orders.read',
  'repair-invoice-tax': 'admin.invoices.write',
  'send-invoice-copy': 'admin.invoices.write',
  'update-invoice-status': 'admin.invoices.write',
  'collect-invoice': 'admin.invoices.write',
  'expire-due-subscriptions': 'admin.invoices.write',
  'get-leads': 'admin.read',
  'list-users': 'admin.users.read',
  'get-user-detail': 'admin.users.read',
  'list-admins': 'admin.users.read',
  'set-admin-role': 'admin.superuser',
  'list-access-rates': 'admin.superuser',
  'save-access-rate': 'admin.superuser',
  'delete-access-rate': 'admin.superuser',
  'list-allocations': 'admin.read',
  'list-allocation-events': 'admin.read',
  'create-allocation': 'admin.superuser',
  'revoke-allocation': 'admin.superuser',
  'override-allocation': 'admin.superuser',
  'list-automation-rules': 'admin.read',
  'save-automation-rule': 'admin.superuser',
  'delete-automation-rule': 'admin.superuser',
  'ops-health-dashboard': 'admin.read',
  'list-model-records': 'admin.read',
  'bulk-suspend-users': 'admin.users.suspend',
  'bulk-assign-tickets': 'admin.tickets.write',
  'bulk-export-desk': 'admin.export',
  'save-mail-template': 'admin.site_settings',
  'reset-mail-template': 'admin.site_settings',
  'get-sales-quote': 'admin.invoices.write',
  'edit-sales-quote': 'admin.invoices.write',
  'send-sales-quote': 'admin.invoices.write',
  'download-sales-quote-pdf': 'admin.invoices.write',
  'revoke-admin': 'admin.superuser',
  'suspend-user': 'admin.users.suspend',
  'unsuspend-user': 'admin.users.suspend',
  'force-logout-user': 'admin.users.suspend',
  'send-password-reset': 'admin.users.reset',
  'create-customer-user': 'admin.users.write',
  'update-customer-user': 'admin.users.write',
  'onboard-customer-user': 'admin.users.identity',
  'correct-customer-identity': 'admin.users.identity',
  'delete-customer-user': 'admin.users.write',
  'assign-user-seat': 'admin.users.write',
  'revoke-user-seat': 'admin.users.write',
  'export-gstr1': 'admin.export',
  'list-resellers': 'admin.export',
  'create-reseller': 'admin.invoices.write',
  'update-reseller': 'admin.invoices.write',
  'list-partner-applications': 'admin.read',
  'review-partner-application': 'admin.invoices.write',
  'authorize-partner-application': 'admin.invoices.write',
  'get-reseller-detail': 'admin.read',
  'list-partner-ops': 'admin.read',
  'update-partner-ops': 'admin.invoices.write',
  'record-reseller-payout': 'admin.invoices.write',
  'record-reseller-repayment': 'admin.invoices.write',
  'get-fulfillment-plane': 'admin.read',
  'run-meter-collectors': 'admin.diagnostics',
  'list-usage-summary': 'admin.invoices.write',
  'invoice-unbilled-usage': 'admin.invoices.write',
  'list-orchestration-jobs': 'admin.read',
  'process-orchestration-batch': 'admin.diagnostics',
  'create-sales-quote': 'admin.invoices.write',
  'list-sales-quotes': 'admin.invoices.write',
  'update-sales-quote': 'admin.invoices.write',
  'burn-retainer-hours': 'admin.invoices.write',
  'list-retainer-ledgers': 'admin.invoices.write',
  'create-renewal-payment-links': 'admin.invoices.write',
  'run-renewal-reminders': 'admin.diagnostics',
  'publish-offer': 'admin.plans.write',
  'list-credit-notes': 'admin.orders.read',
  'marketplace-update-listing': 'admin.plans.write',
  'marketplace-sync-seeds': 'admin.plans.write',
  'marketplace-list-listings': 'admin.read',
  'marketplace-list-private-offers': 'admin.read',
  'marketplace-create-private-offer': 'admin.plans.write',
  'list-reseller-brands': 'admin.read',
  'create-deal-room': 'admin.invoices.write',
  'update-deal-room-status': 'admin.invoices.write',
  'list-deal-rooms': 'admin.read',
  'list-module-licenses': 'admin.read',
  'issue-module-license': 'admin.plans.write',
  'update-module-license': 'admin.plans.write',
  'retry-failed-payment': 'admin.invoices.write',
  'clear-reseller-brand': 'admin.plans.write',
  'list-vdr-rooms': 'admin.read',
  'update-vdr-room-status': 'admin.invoices.write',
  'list-organizations': 'admin.users.read',
  'create-organization': 'admin.users.write',
  'invite-org-member': 'admin.users.write',
  'deliver-credentials': 'admin.provision',
  'reveal-service-credentials': 'admin.provision',
  'list-support-macros': 'admin.read',
  'save-support-macro': 'admin.tickets.write',
  'get-ticket-attachments': 'admin.tickets.read',
  'download-ticket-attachment': 'admin.tickets.read',
  'oss-list-integrations': 'admin.read',
  'oss-upsert-integration': 'admin.integrations',
  'oss-health': 'admin.integrations',
  'approve-order': 'admin.orders.write',
  'sync-services': 'admin.services.write',
  'refund-order': 'admin.refund',
  'list-plans': 'admin.read',
  'save-plan': 'admin.plans.write',
  'delete-plan': 'admin.plans.write',
  'list-addons': 'admin.read',
  'save-addon': 'admin.plans.write',
  'delete-addon': 'admin.plans.write',
  'list-coupons': 'admin.read',
  'save-coupon': 'admin.coupons.write',
  'delete-coupon': 'admin.coupons.write',
  'list-services': 'admin.read',
  'list-cloud-resources': 'admin.read',
  'list-onion-requests': 'admin.read',
  'list-storage-inventory': 'admin.read',
  'list-pages-inventory': 'admin.read',
  'list-workers-inventory': 'admin.read',
  'list-managed-db-inventory': 'admin.read',
  'record-managed-db-host': 'admin.cloud.write',
  'list-tunnels-inventory': 'admin.read',
  'list-containers-inventory': 'admin.read',
  'list-dns-inventory': 'admin.read',
  'list-kv-inventory': 'admin.read',
  'list-queues-inventory': 'admin.read',
  'list-cdn-inventory': 'admin.read',
  'list-waf-inventory': 'admin.read',
  'list-ai-providers-inventory': 'admin.read',
  'list-hosting-power-inventory': 'admin.read',
  'list-platform-subdomains': 'admin.read',
  'upsert-platform-subdomain': 'admin.cloud.write',
  'update-cloud-resource': 'admin.cloud.write',
  'fulfill-onion-request': 'admin.cloud.write',
  'resend-onion-mail': 'admin.cloud.write',
  'delete-cloud-resource': 'admin.cloud.write',
  'update-service': 'admin.services.write',
  'attach-service-customer': 'admin.services.write',
  'update-record-created-at': 'admin.read',
  'update-record-issued-at': 'admin.read',
  'get-payment-settings': 'admin.payment_settings',
  'save-payment-settings': 'admin.payment_settings',
  'get-site-settings': 'admin.site_settings',
  'save-site-settings': 'admin.site_settings',
  'get-provisioning-settings': 'admin.provision',
  'save-provisioning-settings': 'admin.provision',
  'get-integrations': 'admin.integrations',
  'save-integrations': 'admin.integrations',
  'get-nodes': 'admin.read',
  'save-node': 'admin.nodes.write',
  'set-node-api-key': 'admin.nodes.write',
  'delete-node': 'admin.nodes.write',
  'test-node-connection': 'admin.nodes.write',
  'bulk-update-orders': 'admin.orders.write',
  'bulk-delete-orders': 'admin.orders.write',
  'log-activity': 'admin.activity',
  'get-activity-log': 'admin.activity',
  'export-orders-csv': 'admin.export',
  'global-search': 'admin.read',
  'ops-queue': 'admin.read',
  'get-daily-ops': 'admin.read',
  'list-ops-tasks': 'admin.read',
  'save-ops-task': 'admin.read',
  'delete-ops-task': 'admin.read',
  'get-record-ops': 'admin.read',
  'list-record-ops': 'admin.read',
  'add-record-note': 'admin.read',
  'delete-record-note': 'admin.read',
  'save-record-ops': 'admin.read',
  'save-ops-incident': 'admin.diagnostics',
  'notify-customers': 'admin.tickets.write',
  'set-purchases-open': 'admin.site_settings',
  'list-saved-views': 'admin.access',
  'save-saved-view': 'admin.access',
  'delete-saved-view': 'admin.access',
  'search-audit-log': 'admin.activity',
  'get-dashboard-analytics': 'admin.stats',
  'search-platform-logs': 'admin.activity',
  'update-lead': 'admin.invoices.write',
  'get-email-log': 'admin.read',
  'staff-session': 'admin.access',
  'list-admin-notifications': 'admin.access',
  'mark-admin-notification': 'admin.access',
  'dismiss-admin-notification': 'admin.access',
  'list-plan-revisions': 'admin.read',
  'preview-mail-template': 'admin.read',
  'send-staff-mail': 'admin.tickets.write',
  'unsuppress-mail-recipient': 'admin.site_settings',
  'retry-mail-outbox': 'admin.site_settings',
  'drain-mail-outbox': 'admin.site_settings',
  'send-test-mail': 'admin.site_settings',
  'suppress-mail-recipient': 'admin.site_settings',
  'list-referral-rewards': 'admin.read',
  'credit-referral-reward': 'admin.invoices.write',
  'issue-referral-code': 'admin.invoices.write',
  'get-transactions': 'admin.orders.read',
  'update-transaction': 'admin.orders.write',
  'create-manual-service': 'admin.provision',
  'trigger-provision': 'admin.provision',
  'register-domain': 'admin.provision',
  'sync-domain': 'admin.provision',
  'list-domain-services': 'admin.orders.read',
  'list-domain-operations': 'admin.orders.read',
  'domain-control': 'admin.provision',
  'get-domain-console': 'admin.orders.read',
  'domain-console': 'admin.orders.read',
  'execute-domain-transfer': 'admin.provision',
  'get-domain-pricing': 'admin.plans.write',
  'save-domain-pricing': 'admin.plans.write',
  'sync-domain-costs': 'admin.plans.write',
  'save-domain-account-policy': 'admin.plans.write',
  'admin-service-power': 'admin.services.write',
  'test-backend-service': 'admin.diagnostics',
  'sync-litellm-models': 'admin.diagnostics',
  'get-agent-control-plane': 'admin.diagnostics',
  'set-agent-autonomy': 'admin.diagnostics',
  'repair-postgrest': 'admin.diagnostics',
  'get-platform-connectivity': 'admin.diagnostics',
  'save-platform-controls': 'admin.site_settings',
  'sync-catalog-plans': 'admin.plans.write',
  'system-diagnostics': 'admin.diagnostics',
  'system-terminal': 'admin.diagnostics',
  'iam-list': 'admin.users.read',
  'iam-bind': 'admin.users.write',
  'pam-issue': 'admin.users.write',
  'pam-revoke': 'admin.users.write',
};

export function isMasterAdminFromAppMetadata(user: {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
}): boolean {
  const masterAdminEmail = (process.env.MASTER_ADMIN_EMAIL || 'admin@elsxglobal.com').toLowerCase();
  const role = user.app_metadata?.role;
  return (
    user.email?.toLowerCase() === masterAdminEmail ||
    (typeof role === 'string' && MASTER_ROLES.has(role)) ||
    user.app_metadata?.claims_admin === true
  );
}

/**
 * Any staff admin (master or scoped). Used by middleware for /admin UI + /api/admin gate.
 * Scoped roles must still be set in app_metadata by GoTrue admin API.
 */
export function isStaffAdminFromAppMetadata(user: {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
}): boolean {
  return resolveAdminRoleFromAppMetadata(user) !== 'none';
}

export function resolveAdminRoleFromAppMetadata(user: {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
}): AdminRole {
  if (isMasterAdminFromAppMetadata(user)) return 'master';

  const meta = user.app_metadata || {};
  const raw =
    (typeof meta.admin_role === 'string' && meta.admin_role) ||
    (typeof meta.role === 'string' && meta.role) ||
    '';

  const normalized = raw.toLowerCase().trim();
  if (!normalized) return 'none';
  if (MASTER_ROLES.has(normalized)) return 'master';
  return SCOPED_ROLE_ALIASES[normalized] || 'none';
}

/** Map DB `admin_users.role` into the canonical AdminRole set. */
export function normalizeAdminUsersRole(dbRole: string | null | undefined): AdminRole {
  if (!dbRole) return 'none';
  const normalized = dbRole.toLowerCase().trim();
  if (MASTER_ROLES.has(normalized) || normalized === 'admin') return 'master';
  return SCOPED_ROLE_ALIASES[normalized] || 'none';
}

export function permissionsForRole(role: AdminRole): ReadonlySet<AdminPermission> {
  if (role === 'none') return new Set();
  return ROLE_PERMISSIONS[role];
}

export function canPerformAdminAction(role: AdminRole, action: string): boolean {
  if (role === 'none') return false;
  if (MASTER_ONLY_ACTIONS.has(action) && role !== 'master') return false;
  if (role === 'master') return true;
  const required = ADMIN_ACTION_PERMISSIONS[action] || 'admin.approvals';
  return permissionsForRole(role).has(required);
}

export function isMasterRole(role: AdminRole): boolean {
  return role === 'master';
}

export function hasAdminPermission(role: AdminRole, permission: AdminPermission): boolean {
  return permissionsForRole(role).has(permission);
}
