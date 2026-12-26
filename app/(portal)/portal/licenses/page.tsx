'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ProductConsole } from '@/components/console/ProductConsole';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { MODULE_LICENSE_SKUS, mapPlanToLicenseSku } from '@/lib/licensing/skuMap';
import { getPlan } from '@/lib/platform/plan-registry';

type LicenseRow = {
  id: string;
  product_id: string;
  holder_type: string;
  tier: string;
  status: string;
  expires_at: string;
  seats: number;
  sku_id: string | null;
  white_label_enabled: boolean;
};

function checkoutHref(skuId: string) {
  return `/vaulthost/checkout?plan=${encodeURIComponent(skuId)}`;
}

export default function PortalLicensesPage() {
  const [rows, setRows] = useState<LicenseRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/portal/licenses')
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(typeof json.error === 'string' ? json.error : json.error?.message || 'Could not load licenses');
          return;
        }
        setRows(json.data?.licenses || []);
      })
      .catch(() => setError('Could not load licenses'));
  }, []);

  const held = new Set(rows.map((r) => r.sku_id).filter(Boolean) as string[]);

  return (
    <ProductConsole
      deskId="licenses"
      metrics={[
        { label: 'Licenses', value: rows.length },
        { label: 'Active', value: rows.filter((r) => r.status === 'active').length, tone: 'good' },
        { label: 'Expiring', value: rows.filter((r) => Date.parse(r.expires_at) < Date.now() + 14 * 86400000).length, tone: 'warn' },
      ]}
    >
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      <p className="text-xs text-text-muted-v4">
        Paid module SKUs mint a dated license after payment is claimed. Missing or expired licenses block analytics, deal room, VaultVDR, and reseller office actions.
      </p>
      {rows.length === 0 ? (
        <ConsoleEmpty
          title="No licenses on this account"
          hint="Buy a module SKU below. The license appears here after fulfillment."
        />
      ) : (
        <div className="overflow-x-auto rounded border border-hairline">
          <table className="w-full text-left text-[12.5px]">
            <thead className="bg-muted/30 text-[10px] uppercase tracking-wide text-text-muted-v4">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Tier</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Seats</th>
                <th className="px-3 py-2">Expires</th>
                <th className="px-3 py-2">Renew</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const sku = row.sku_id || mapPlanToLicenseSku(row.sku_id)?.skuId;
                return (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="px-3 py-2 font-medium">{row.product_id}</td>
                    <td className="px-3 py-2">{row.tier}</td>
                    <td className="px-3 py-2">{row.status}</td>
                    <td className="px-3 py-2">{row.seats}</td>
                    <td className="px-3 py-2">{new Date(row.expires_at).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2">
                      {sku ? (
                        <Link href={checkoutHref(sku)} className="text-signal underline">
                          Renew
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="space-y-2">
        <h2 className="text-sm font-medium">Buy a module license</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {MODULE_LICENSE_SKUS.map((skuId) => {
            const plan = getPlan(skuId);
            if (!plan) return null;
            return (
              <li key={skuId} className="rounded border border-hairline p-3 text-sm">
                <p className="font-medium">{plan.name}</p>
                <p className="text-xs text-text-muted-v4">{plan.short_description}</p>
                <Link href={checkoutHref(skuId)} className="mt-2 inline-block text-signal underline">
                  {held.has(skuId) ? 'Renew' : 'Buy'} {plan.name}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </ProductConsole>
  );
}
