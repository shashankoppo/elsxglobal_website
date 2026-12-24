'use client';

import { useEffect, useState } from 'react';
import { ProductConsole } from '@/components/console/ProductConsole';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';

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
      {rows.length === 0 ? (
        <ConsoleEmpty
          title="No licenses on this account"
          hint="Reseller, analytics, deal room, and VaultVDR licenses appear here after they are issued."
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
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-hairline">
                  <td className="px-3 py-2 font-medium">{row.product_id}</td>
                  <td className="px-3 py-2">{row.tier}</td>
                  <td className="px-3 py-2">{row.status}</td>
                  <td className="px-3 py-2">{row.seats}</td>
                  <td className="px-3 py-2">{new Date(row.expires_at).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ProductConsole>
  );
}
