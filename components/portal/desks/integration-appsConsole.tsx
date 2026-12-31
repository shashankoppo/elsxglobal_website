'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage, type DeskRow } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'integration-apps';
const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';

type Listing = { slug: string; name: string; category?: string; tagline?: string; maturity?: string; status?: string };

export function IntegrationAppsConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [installs, setInstalls] = useState<DeskRow[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [slug, setSlug] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [installRes, listRes] = await Promise.all([
      fetch('/api/marketplace/installs', { cache: 'no-store' }),
      fetch('/api/marketplace/listings', { cache: 'no-store' }),
    ]);
    const installJson = await installRes.json().catch(() => null);
    const listJson = await listRes.json().catch(() => null);
    if (!installRes.ok) {
      setConnected(false);
      setInstalls([]);
      setListings([]);
      setError(apiErrorMessage(installJson, 'Marketplace installs could not be loaded.'));
      setLoading(false);
      return;
    }
    setConnected(true);
    const rows = Array.isArray(installJson?.data?.installs) ? installJson.data.installs : [];
    setInstalls(
      rows.map((row: Record<string, unknown>, index: number) => {
        const listing = row.listing && typeof row.listing === 'object' ? (row.listing as Record<string, unknown>) : {};
        const slugValue = String(row.slug || listing.slug || row.listing_id || index);
        return {
          id: String(row.id || slugValue),
          name: String(row.name || listing.name || slugValue),
          status: String(row.status || 'enabled'),
          environment: null,
          metadata: { ...listing, ...row, slug: slugValue },
        };
      }),
    );
    if (!listRes.ok) {
      setListings([]);
      setError(apiErrorMessage(listJson, 'Marketplace listings could not be loaded.'));
    } else {
      setError(null);
      setListings(Array.isArray(listJson?.data?.listings) ? listJson.data.listings : []);
    }
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/marketplace', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filteredInstalls = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return installs;
    return installs.filter((row) => `${row.name} ${row.status} ${String(row.metadata.slug || '')}`.toLowerCase().includes(q));
  }, [installs, search]);

  const filteredListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return listings;
    return listings.filter((row) => `${row.slug} ${row.name} ${row.category || ''}`.toLowerCase().includes(q));
  }, [listings, search]);

  if (!service) return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  if (leaf && !leaves.some((item) => item.id === leaf) && !['records', 'events'].includes(leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  async function enable(nextSlug: string) {
    const value = nextSlug.trim();
    if (!value) return;
    setBusy(true);
    setNotice(null);
    const res = await fetch('/api/marketplace/installs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: value }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The module was not enabled.'));
      return;
    }
    setError(null);
    setNotice('Module enabled. This writes an entitlement.');
    setSlug('');
    await load();
  }

  async function disable(nextSlug: string) {
    setBusy(true);
    const res = await fetch('/api/marketplace/installs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: nextSlug, action: 'uninstall' }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The module was not disabled.'));
      return;
    }
    await load();
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Apps"
        description="Installed modules on this account. Enable writes an entitlement."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/marketplace', label: 'Marketplace' },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      {service?.existingDesk ? null : (
        <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      )}
      <ProviderStatusBanner
        connected={connected}
        provider="Marketplace"
        detail={connected ? 'Installs and listings load from the marketplace API.' : 'Marketplace API is unavailable. The desk shows the marketplace API error.'}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Enabled" value={loading ? null : installs.length} />
        <HonestMeter label="Listings" value={loading ? null : listings.length} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-good">{notice}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading apps…</p> : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter modules" />

      {(activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'installs' || activeLeaf === 'settings' || activeLeaf === 'catalog') && (
        <div className="flex flex-wrap gap-2">
          <input value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="module-slug" className={inputClass} />
          <ConsoleBtn variant="primary" onClick={() => void enable(slug)} disabled={busy || !slug.trim()}>
            Enable module
          </ConsoleBtn>
        </div>
      )}

      {!loading && filteredInstalls.length === 0 && (activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'installs') ? (
        <ConsoleEmpty title="No enabled modules" hint="Enable a module from the catalog. Empty stays empty until an install is recorded." />
      ) : null}

      {(activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'installs') && filteredInstalls.length > 0 ? (
        <div className="overflow-x-auto rounded border border-hairline">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-text-muted-v4">
              <tr>
                <th className="p-2">Module</th>
                <th className="p-2">Slug</th>
                <th className="p-2">Status</th>
                <th className="p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredInstalls.map((row) => {
                const slugValue = String(row.metadata.slug || row.name);
                return (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{slugValue}</td>
                    <td className="p-2">{row.status}</td>
                    <td className="p-2">
                      <ConsoleBtn variant="danger" onClick={() => void disable(slugValue)} disabled={busy}>
                        Disable
                      </ConsoleBtn>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {activeLeaf === 'events' ? (
        <ConsoleEmpty title="Install events are not a separate feed" hint="Enabled modules are listed on Records. Catalog search uses marketplace listings when the adapter is connected." />
      ) : null}

      {activeLeaf === 'settings' || activeLeaf === 'overview' || activeLeaf === 'catalog' ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Published listings</p>
          {filteredListings.length === 0 ? (
            <ConsoleEmpty title="No listings loaded" hint={connected ? 'No published modules match this filter.' : 'Listings stay empty until the marketplace adapter answers.'} />
          ) : (
            filteredListings.map((row) => (
              <div key={row.slug} className="flex flex-wrap items-center justify-between gap-2 rounded border border-hairline p-3 text-sm">
                <span>
                  {row.name} · {row.category || 'uncategorized'} · {row.maturity || row.status || 'listed'}
                </span>
                <ConsoleBtn onClick={() => void enable(row.slug)} disabled={busy}>
                  Enable
                </ConsoleBtn>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

export default IntegrationAppsConsole;
