import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('admin list search applies before truncated pages', () => {
  it('filters usage records on the server before the row cap', () => {
    const src = read('app/api/admin/route.ts');
    const start = src.indexOf("if (action === 'list-usage-summary')");
    const slice = src.slice(start, start + 1800);
    expect(slice).toMatch(/usageQuery\.or/);
    expect(slice.indexOf('usageQuery.or')).toBeLessThan(slice.indexOf('const { data: rows'));
  });

  it('searches leads past the first page and keeps the unfiltered list contract', () => {
    const src = read('lib/admin/actions/reportingReads.ts');
    expect(src).toMatch(/parseListQuery\(payload, \{ limit: 200 \}\)/);
    expect(src).toMatch(/full_name', 'work_email', 'company'/);
    expect(read('app/admin/quotes/page.tsx')).toMatch(/row.work_email \|\| row.email/);
    expect(read('app/admin/quotes/page.tsx')).toMatch(/row.full_name \|\| row.name/);
  });

  it('wires billing subscriptions to server search and pagination', () => {
    const ui = read('app/admin/billing/page.tsx');
    expect(ui).toMatch(/billing\/subscriptions\?limit=20&page=/);
    expect(ui).toMatch(/search=\$\{encodeURIComponent\(debouncedSubSearch\)\}/);
    expect(read('app/api/admin/billing/subscriptions/route.ts')).toMatch(/user_email/);
  });

  it('resets leftover layout filters when the desk path changes', () => {
    const src = read('app/admin/layout-client.tsx');
    expect(src).toMatch(/setSearchQuery\(String\(params.get\('q'\) \|\| ''\)\)/);
    expect(src).toMatch(/setStatusFilter\(String\(params.get\('status'\) \|\| 'all'\)/);
  });

  it('returns a public error when both payment tables fail to load', () => {
    const src = read('app/api/admin/route.ts');
    expect(src).toMatch(/Unable to load transactions/);
    expect(src).toMatch(/customer_email/);
    expect(src).toMatch(/pgRowsOrEmpty\('payment_transactions'/);
    expect(src).toMatch(/Orders could not be loaded/);
    expect(src).toMatch(/No customer account exists for that email/);
  });

  it('loads only the active admin desk instead of every list on each navigation', () => {
    const src = read('app/admin/layout-client.tsx');
    expect(src).toMatch(/deskId === 'overview' \|\| deskId === 'admin' \|\| deskId === 'orders'/);
    expect(src).not.toMatch(/void fetchOrders\(\);\n    void fetchTickets\(\);\n    void fetchInvoices\(\);\n    void fetchUsers\(\);/);
  });
});
