'use client';

import { useCallback, useEffect, useState } from 'react';
import { billingApiError, fetchBillingJson, unwrapBillingPayload } from '@/lib/billing/billingDeskClient';
import type { CustomerBillingSnapshot } from '@/lib/billing/customerBillingSnapshot';

export function useBillingSnapshot() {
  const [snapshot, setSnapshot] = useState<CustomerBillingSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { ok, status, json } = await fetchBillingJson('/api/cloud/billing?snapshot=true');
      if (status === 401) {
        setSnapshot(null);
        setUnauthorized(true);
        setError('Sign in to see billing records.');
        return;
      }
      if (!ok) {
        setSnapshot(null);
        setUnauthorized(false);
        setError(billingApiError(json, 'Billing records could not be loaded.'));
        return;
      }
      const data = unwrapBillingPayload<CustomerBillingSnapshot>(json);
      setUnauthorized(false);
      setError('');
      setSnapshot({
        orders: Array.isArray(data.orders) ? data.orders : [],
        invoices: Array.isArray(data.invoices) ? data.invoices : [],
        subscriptions: Array.isArray(data.subscriptions) ? data.subscriptions : [],
        creditNotes: Array.isArray(data.creditNotes) ? data.creditNotes : [],
        wallet: data.wallet || null,
        walletOwnerId: typeof data.walletOwnerId === 'string' ? data.walletOwnerId : '',
        wallets: Array.isArray(data.wallets) ? data.wallets : [],
        walletLedger: Array.isArray(data.walletLedger) ? data.walletLedger : [],
        walletLedgerUnavailable: Boolean(data.walletLedgerUnavailable),
        usageCharges: Array.isArray(data.usageCharges) ? data.usageCharges : [],
        usageUnavailable: Boolean(data.usageUnavailable),
        quotesCount: typeof data.quotesCount === 'number' ? data.quotesCount : null,
      });
    } catch {
      setSnapshot(null);
      setError('Billing records could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { snapshot, loading, error, unauthorized, reload: load };
}
