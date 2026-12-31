/**
 * Customer billing snapshot for the portal desk and cloud billing API.
 * User-scoped reads only. Empty arrays stay empty. Wallet null means no row.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { listBillingOwnerIds } from '@/lib/portal/serviceAccess';
import {
  CUSTOMER_INVOICE_SELECT,
  CUSTOMER_ORDER_SELECT,
  CUSTOMER_SUBSCRIPTION_SELECT,
  customerSafeInvoice,
  customerSafeOrder,
} from '@/lib/portal/customerPurchases';

type Row = Record<string, unknown>;
type Session = SupabaseClient;

export type CustomerWallet = {
  user_id: string;
  balance_paise: number | null;
  lifetime_credited_paise: number | null;
};

export type CustomerWalletLedgerRow = {
  id: string;
  user_id: string | null;
  amount_paise: number | null;
  balance_after_paise: number | null;
  type: string | null;
  description: string | null;
  created_at: string | null;
};

export type CustomerUsageCharge = {
  id: string;
  product_type: string | null;
  quantity: number | null;
  unit: string | null;
  amount_paise: number | null;
  invoiced: boolean;
  created_at: string | null;
};

export type CustomerBillingSnapshot = {
  orders: Row[];
  invoices: Row[];
  subscriptions: Row[];
  creditNotes: Row[];
  wallet: CustomerWallet | null;
  walletOwnerId: string;
  wallets: CustomerWallet[];
  walletLedger: CustomerWalletLedgerRow[];
  walletLedgerUnavailable: boolean;
  usageCharges: CustomerUsageCharge[];
  usageUnavailable: boolean;
  quotesCount: number | null;
};

function mergeById(rows: Row[]): Row[] {
  const map = new Map<string, Row>();
  for (const row of rows) {
    const id = String(row.id || '');
    if (id && !map.has(id)) map.set(id, row);
  }
  return Array.from(map.values());
}

function asNumber(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export async function loadCustomerBillingSnapshot(
  session: Session,
  userId: string,
  email?: string | null,
): Promise<CustomerBillingSnapshot> {
  const ownerIds = await listBillingOwnerIds(session, userId);
  const normalizedEmail = String(email || '').trim().toLowerCase();

  const [
    ordersByOwner,
    ordersByEmail,
    invoicesRes,
    subscriptionsRes,
    notesRes,
    walletRes,
    ledgerRes,
    usageRes,
    quotesRes,
  ] = await Promise.all([
    session
      .from('hosting_orders')
      .select(CUSTOMER_ORDER_SELECT)
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false })
      .limit(500),
    normalizedEmail
      ? session
          .from('hosting_orders')
          .select(CUSTOMER_ORDER_SELECT)
          .ilike('user_email', normalizedEmail)
          .order('created_at', { ascending: false })
          .limit(500)
      : Promise.resolve({ data: [] as Row[], error: null }),
    session
      .from('hosting_invoices')
      .select(CUSTOMER_INVOICE_SELECT)
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false })
      .limit(500),
    session
      .from('hosting_subscriptions')
      .select(CUSTOMER_SUBSCRIPTION_SELECT)
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false })
      .limit(500),
    session
      .from('credit_notes')
      .select('id, order_id, invoice_id, amount, reason, refund_reference, created_at, user_id')
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false })
      .limit(200),
    session
      .from('credit_balances')
      .select('user_id, balance_paise, lifetime_credited_paise')
      .in('user_id', ownerIds),
    session
      .from('credit_ledger')
      .select('id, user_id, amount_paise, balance_after_paise, type, description, created_at')
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false })
      .limit(50),
    session
      .from('usage_records')
      .select('id, product_type, quantity, unit, amount_paise, invoiced, created_at, user_id')
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false })
      .limit(50),
    session.from('sales_quotes').select('id', { count: 'exact', head: true }).in('user_id', ownerIds),
  ]);

  if (ordersByOwner.error) {
    throw new Error('ORDERS_UNAVAILABLE');
  }
  if (invoicesRes.error) {
    throw new Error('INVOICES_UNAVAILABLE');
  }
  if (notesRes.error) {
    throw new Error('CREDIT_NOTES_UNAVAILABLE');
  }
  if (walletRes.error) {
    throw new Error('WALLET_UNAVAILABLE');
  }

  const orders = mergeById([
    ...((ordersByOwner.data || []) as Row[]),
    ...((ordersByEmail.data || []) as Row[]),
  ])
    .map((row) => customerSafeOrder(row))
    .filter(Boolean) as Row[];

  const invoices = mergeById((invoicesRes.data || []) as Row[])
    .map((row) => customerSafeInvoice(row))
    .filter(Boolean) as Row[];

  const wallets: CustomerWallet[] = ((walletRes.data || []) as Row[]).map((row) => ({
    user_id: String(row.user_id || ''),
    balance_paise: asNumber(row.balance_paise),
    lifetime_credited_paise: asNumber(row.lifetime_credited_paise),
  }));
  const wallet = wallets.find((row) => row.user_id === userId) || wallets[0] || null;

  const usageCharges: CustomerUsageCharge[] = usageRes.error
    ? []
    : ((usageRes.data || []) as Row[]).map((row) => ({
        id: String(row.id || ''),
        product_type: row.product_type == null ? null : String(row.product_type),
        quantity: asNumber(row.quantity),
        unit: row.unit == null ? null : String(row.unit),
        amount_paise: asNumber(row.amount_paise),
        invoiced: Boolean(row.invoiced),
        created_at: row.created_at == null ? null : String(row.created_at),
      }));

  return {
    orders,
    invoices,
    subscriptions: ((subscriptionsRes.data || []) as Row[]).filter((row) => row.id),
    creditNotes: notesRes.error ? [] : ((notesRes.data || []) as Row[]),
    wallet,
    walletOwnerId: wallet?.user_id || userId,
    wallets,
    walletLedger: ledgerRes.error
      ? []
      : ((ledgerRes.data || []) as Row[]).map((row) => ({
          id: String(row.id || ''),
          user_id: row.user_id == null ? null : String(row.user_id),
          amount_paise: asNumber(row.amount_paise),
          balance_after_paise: asNumber(row.balance_after_paise),
          type: row.type == null ? null : String(row.type),
          description: row.description == null ? null : String(row.description),
          created_at: row.created_at == null ? null : String(row.created_at),
        })),
    walletLedgerUnavailable: Boolean(ledgerRes.error),
    usageCharges,
    usageUnavailable: Boolean(usageRes.error),
    quotesCount: quotesRes.error ? null : quotesRes.count ?? 0,
  };
}
