import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeCustomerEmail, pickOrderForService, resolveServiceCustomerEmail } from '@/lib/admin/serviceCustomer';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('staff service customer identity', () => {
  it('prefers the stored order email, then the live account email', () => {
    expect(normalizeCustomerEmail(' Owner@Example.COM ')).toBe('owner@example.com');
    const authEmails = new Map([['user-1', 'live@example.com']]);
    expect(resolveServiceCustomerEmail({ orderEmail: 'order@example.com', userId: 'user-1', authEmails })).toBe(
      'order@example.com',
    );
    expect(resolveServiceCustomerEmail({ orderEmail: '', userId: 'user-1', authEmails })).toBe('live@example.com');
    expect(resolveServiceCustomerEmail({ orderEmail: '', userId: 'missing', authEmails })).toBe('');
  });

  it('links a service to its order, or to the one order that matches hostname', () => {
    const orders = [
      { id: 'ord-1', user_id: 'user-1', domain: 'alpha.example', user_email: 'a@example.com' },
      { id: 'ord-2', user_id: 'user-1', domain: 'beta.example', user_email: '' },
    ];
    expect(pickOrderForService({ order_id: 'ord-2', user_id: 'user-1' }, orders)?.id).toBe('ord-2');
    expect(pickOrderForService({ user_id: 'user-1', hostname: 'beta.example' }, orders)?.id).toBe('ord-2');
    expect(pickOrderForService({ user_id: 'user-1', hostname: 'other.example' }, orders)).toBeNull();
  });

  it('loads account emails on the services desk and can attach a customer', () => {
    const route = read('app/api/admin/route.ts');
    const desk = read('app/admin/components/tickets-users-tab.tsx');
    expect(route).toMatch(/loadAuthEmailsByUserId/);
    expect(route).toMatch(/attach-service-customer/);
    expect(read('lib/admin/serviceCustomer.ts')).toMatch(/user_email: email \|\| null/);
    expect(desk).toMatch(/attach-service-customer/);
    expect(desk).toMatch(/visibilitychange/);
    expect(desk).not.toMatch(/No email on the order/);
  });
});
