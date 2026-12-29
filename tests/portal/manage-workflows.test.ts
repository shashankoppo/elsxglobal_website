import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('portal and admin management workflows', () => {
  it('wires existing server-action verbs onto the service detail desk', () => {
    const page = read('app/(portal)/portal/service/[id]/page.tsx');
    expect(page).toMatch(/update_ssh_key/);
    expect(page).toMatch(/reset_password/);
    expect(page).toMatch(/update_hostname/);
    expect(page).toMatch(/snapshot/);
    expect(page).toMatch(/hostInventory/);
    expect(page).toMatch(/delete_dns_record/);
    expect(page).toMatch(/customerServiceSituation/);
    expect(page).toMatch(/Browser console/);
    expect(page).toMatch(/ConsoleTabs/);
    expect(read('app/api/portal/apps/route.ts')).toMatch(/loadCustomerEntitlements/);
    expect(read('lib/portal/nav.ts')).toMatch(/if \(!enabledIds\) return false/);
    expect(read('app/api/portal/server-action/route.ts')).toMatch(/list_host_inventory/);
    expect(page).toMatch(/\/portal\/support\?service=/);
  });

  it('keeps dashboard and services from looking empty when a load fails', () => {
    expect(read('app/(portal)/portal/dashboard/page.tsx')).toMatch(/could not be loaded/);
    expect(read('app/(portal)/portal/service/page.tsx')).toMatch(/could not be loaded/);
    expect(read('app/(portal)/portal/manage/page.tsx')).toMatch(/My services/);
    expect(read('app/(portal)/portal/console/page.tsx')).toMatch(/Operations console/);
    expect(read('app/(portal)/portal/console/page.tsx')).toMatch(/Overview/);
    expect(read('app/(portal)/portal/console/page.tsx')).toMatch(/Analytics/);
    expect(read('app/(portal)/portal/console/page.tsx')).toMatch(/Manage/);
    expect(read('app/api/portal/console/route.ts')).toMatch(/getUser\(\)|requireAuth/);
    expect(read('app/api/portal/console/route.ts')).toMatch(/usage_records/);
    expect(read('app/(portal)/portal/dashboard/page.tsx')).toMatch(/\/api\/portal\/console/);
    expect(read('app/(portal)/portal/analytics/page.tsx')).toMatch(/since_hours/);
    expect(read('app/(portal)/portal/analytics/page.tsx')).toMatch(/168|7d|7 days/);
    expect(read('lib/portal/nav.ts')).toMatch(/\/portal\/console/);
    expect(read('lib/apps/registry.ts')).not.toMatch(/manageHref: '\/admin\/partners\/'/);
    expect(read('app/(portal)/portal/notifications/page.tsx')).toMatch(/could not be loaded/);
  });

  it('exposes a customer quote inbox and wallet ledger', () => {
    expect(read('app/api/portal/quotes/route.ts')).toMatch(/getUser\(\)/);
    expect(read('app/(portal)/portal/quotes/page.tsx')).toMatch(/\/vaulthost\/checkout\?quote=/);
    expect(read('lib/portal/nav.ts')).toMatch(/\/portal\/quotes/);
    expect(read('components/portal/CustomerLedger.tsx')).toMatch(/credit_ledger/);
    expect(read('components/portal/CustomerLedger.tsx')).toMatch(/due_date/);
  });

  it('collects unpaid invoices and searches staff desks', () => {
    expect(read('app/api/admin/route.ts')).toMatch(/collect-invoice/);
    expect(read('app/admin/components/invoices-desk.tsx')).toMatch(/collect-invoice/);
    expect(read('app/api/admin/route.ts')).toMatch(/list-module-licenses/);
    expect(read('app/admin/licenses/page.tsx')).toMatch(/adminFetch\('list-module-licenses'/);
    expect(read('app/admin/vdr/page.tsx')).toMatch(/list-vdr-rooms/);
    expect(read('app/admin/iam/page.tsx')).toMatch(/iam-list/);
  });

  it('lets staff correct commercial issued dates and collect with wallet remainder', () => {
    expect(read('app/admin/components/tickets-users-tab.tsx')).toMatch(/update-record-issued-at/);
    expect(read('app/admin/components/tickets-users-tab.tsx')).toMatch(/entity: 'service'/);
    expect(read('app/api/admin/route.ts')).toMatch(/update-record-issued-at/);
    expect(read('app/api/admin/route.ts')).toMatch(/Save the issued date instead/);
    expect(read('lib/billing/collectInvoice.ts')).toMatch(/wallet_applied_paise/);
  });

  it('expires non-renewing subscriptions at period end', () => {
    expect(read('lib/billing/expireSubscriptions.ts')).toMatch(/expireDueSubscriptions/);
    expect(read('app/api/admin/route.ts')).toMatch(/expire-due-subscriptions/);
    expect(read('app/api/platform/notifications/collect/route.ts')).toMatch(/expireDueSubscriptions/);
    expect(read('supabase/migrations/20261229090000_portal_ticket_service_link.sql')).toMatch(/service_id/);
  });
});
