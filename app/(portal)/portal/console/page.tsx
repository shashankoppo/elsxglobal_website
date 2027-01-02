'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { CONTACT } from '@/lib/contact';
import { ConsolePageHeader, ConsoleChip } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import {
  relatedOpsResources,
  searchOpsResources,
  type OpsNextAction,
  type OpsResource,
} from '@/lib/portal/opsConsole';
import { Loader2, RefreshCw } from 'lucide-react';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

const DESK_WORKFLOW_ID = 'console';

type ConsolePayload = {
  resources: OpsResource[];
  desks: Array<{ id: string; name: string; href: string }>;
  invoices: Array<{ id: string; number: string; status: string }>;
  tickets: Array<{ id: string; title: string; status: string }>;
  notifications: Array<{ id: string; title: string; href: string; read: boolean }>;
  nextActions: OpsNextAction[];
};

export default function OperationsConsolePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab') || 'overview';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payload, setPayload] = useState<ConsolePayload | null>(null);
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [group, setGroup] = useState('All');
  const [tab, setTab] = useState<'inventory' | 'access' | 'activity' | 'desks'>('inventory');
  const [selectedId, setSelectedId] = useState('');

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace('/portal/login?redirect=%2Fportal%2Fconsole%2F');
        return;
      }
      const res = await fetch('/api/portal/console/');
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        router.replace('/portal/login?redirect=%2Fportal%2Fconsole%2F');
        return;
      }
      if (!res.ok) {
        setPayload(null);
        setError(typeof json.error === 'string' ? json.error : json.error?.message || 'Console inventory could not be loaded.');
        return;
      }
      const data = (json.data || json) as ConsolePayload;
      setPayload(data);
      setSelectedId((current) => current || data.resources[0]?.id || '');
    } catch {
      setPayload(null);
      setError('Console inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useDeskSync({ path: '/portal/console', onRemoteChange: () => void load({ silent: true }) });

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (tabParam === 'records' || tabParam === 'inventory') setTab('inventory');
    else if (tabParam === 'events' || tabParam === 'activity') setTab('activity');
    else if (tabParam === 'settings' || tabParam === 'desks') setTab('desks');
    else if (tabParam === 'access') setTab('access');
  }, [tabParam]);

  const resources = useMemo(() => payload?.resources || [], [payload]);
  const groups = useMemo(() => ['All', ...Array.from(new Set(resources.map((row) => row.group)))], [resources]);
  const visible = useMemo(() => {
    const scoped = group === 'All' ? resources : resources.filter((row) => row.group === group);
    return searchOpsResources(scoped, query);
  }, [resources, group, query]);
  const selected = visible.find((row) => row.id === selectedId) || visible[0] || null;
  const related = relatedOpsResources(resources, selected);

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-signal" />
      </div>
    );
  }

  if (error) {
    return (
      <ConsoleEmpty
        title="Console unavailable"
        hint={error}
        action={<ConsoleBtn onClick={() => void load()}>Retry</ConsoleBtn>}
      />
    );
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Operations console"
        description="One signed-in console for every product on this account. Servers, domains, mailboxes, paid cloud inventory, invoices, and tickets share the same resource list. Adapter status stays on the matching desk."
        breadcrumbs={[{ href: '/portal', label: 'Portal' }, { label: 'Console' }]}
        actions={
          <ConsoleBtn onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </ConsoleBtn>
        }
        metrics={[
          { label: 'Resources', value: resources.length, tone: 'signal' },
          { label: 'Servers', value: resources.filter((row) => row.kind === 'compute').length },
          { label: 'Domains', value: resources.filter((row) => row.kind === 'domain').length },
          { label: 'Paid desks', value: payload?.desks.length || 0 },
        ]}
      />

      <ProviderStatusBanner
        connected={!error}
        provider="Operations inventory"
        detail="Console inventory is a signed-in read of servers, domains, invoices, and tickets."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Resources" value={resources.length} />
        <HonestMeter label="Servers" value={resources.filter((row) => row.kind === 'compute').length} />
        <HonestMeter label="Invoices" value={payload?.invoices.length ?? null} />
        <HonestMeter label="Open tickets" value={payload?.tickets.length ?? null} />
      </div>

      <ConsoleTabs
        items={[
          { label: 'Inventory', active: tab === 'inventory', onClick: () => setTab('inventory') },
          { label: 'Access', active: tab === 'access', onClick: () => setTab('access') },
          { label: 'Activity', active: tab === 'activity', onClick: () => setTab('activity') },
          { label: 'Desks', active: tab === 'desks', onClick: () => setTab('desks') },
        ]}
      />

      {(payload?.nextActions || []).length > 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {(payload?.nextActions || []).map((action) => (
            <Link
              key={action.id}
              href={action.href}
              className="rounded-md border border-hairline bg-ink-surface px-3 py-2 text-[12px] hover:border-signal"
            >
              {action.label}
            </Link>
          ))}
        </div>
      ) : null}

      {tab === 'inventory' ? (
        <div className="grid lg:grid-cols-[220px_1fr_280px] gap-3">
          <aside className="rounded-md border border-hairline bg-ink-surface p-2 space-y-1">
            {groups.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setGroup(item)}
                className={`w-full text-left px-2 py-1.5 rounded text-[12px] ${group === item ? 'bg-signal/10 text-signal' : 'text-text-secondary-v4'}`}
              >
                {item}
              </button>
            ))}
          </aside>
          <section className="rounded-md border border-hairline bg-ink-surface p-3 space-y-3 min-w-0">
            <ConsoleToolbar search={query} onSearchChange={setQuery} searchPlaceholder="Search hostname, IP, plan, desk…" />
            {visible.length === 0 ? (
              <ConsoleEmpty title="No matching resources" hint="Clear the search or order the product this account still needs." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px]">
                  <thead className="text-text-muted-v4">
                    <tr>
                      <th className="py-1.5 pr-2 font-medium">Name</th>
                      <th className="py-1.5 pr-2 font-medium">Kind</th>
                      <th className="py-1.5 pr-2 font-medium">Status</th>
                      <th className="py-1.5 font-medium">Open</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((row) => (
                      <tr
                        key={row.id}
                        className={`border-t border-hairline cursor-pointer ${selected?.id === row.id ? 'bg-signal/5' : ''}`}
                        onClick={() => setSelectedId(row.id)}
                      >
                        <td className="py-2 pr-2 font-medium text-text-primary-v4">{row.name}</td>
                        <td className="py-2 pr-2 text-text-secondary-v4">{row.kind}</td>
                        <td className="py-2 pr-2 text-text-secondary-v4">{row.status}</td>
                        <td className="py-2">
                          <Link href={row.href} className="text-signal hover:underline" onClick={(event) => event.stopPropagation()}>
                            Desk
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <aside className="rounded-md border border-hairline bg-ink-surface p-3 space-y-3">
            {selected ? (
              <>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4">Selected</p>
                  <h2 className="text-sm font-semibold text-text-primary-v4 mt-1">{selected.name}</h2>
                  <p className="text-[12px] text-text-secondary-v4 mt-1">{selected.planName || selected.group} · {selected.status}</p>
                </div>
                {selected.hostname ? <p className="text-[12px] font-mono">{selected.hostname}</p> : null}
                {selected.ipAddress ? <p className="text-[12px] font-mono">{selected.ipAddress}</p> : null}
                <div className="flex flex-wrap gap-2">
                  <Link href={selected.href} className="console-btn" data-variant="primary">Open desk</Link>
                  {selected.consoleHref ? <Link href={selected.consoleHref} className="console-btn">Browser console</Link> : null}
                  <Link href={`/portal/support?service=${encodeURIComponent(selected.id.replace(/^[^:]+:/, ''))}`} className="console-btn">Support</Link>
                </div>
                {related.length > 0 ? (
                  <div className="space-y-1">
                    <p className="text-[10px] uppercase tracking-wider text-text-muted-v4">Related on this name</p>
                    {related.map((row) => (
                      <button key={row.id} type="button" className="block text-[12px] text-signal" onClick={() => setSelectedId(row.id)}>
                        {row.group}: {row.name}
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-[12px] text-text-muted-v4">Select a resource to inspect it.</p>
            )}
          </aside>
        </div>
      ) : null}

      {tab === 'access' ? (
        <section className="rounded-md border border-hairline bg-ink-surface p-4 space-y-3">
          <p className="text-[12px] text-text-secondary-v4">
            Server login, password, and SSH appear on the service desk after staff delivery. This console lists the machine and opens that desk.
          </p>
          <div className="grid sm:grid-cols-2 gap-2">
            {resources.filter((row) => row.kind === 'compute').map((row) => (
              <div key={row.id} className="rounded-md border border-hairline p-3 space-y-2">
                <p className="text-sm font-medium">{row.name}</p>
                <p className="text-[12px] text-text-muted-v4">{row.ipAddress || 'Static IPv4 not saved'} · {row.status}</p>
                <div className="flex flex-wrap gap-2">
                  <Link href={row.href} className="console-btn">Manage</Link>
                  {row.consoleHref ? <Link href={row.consoleHref} className="console-btn" data-variant="primary">Console</Link> : null}
                </div>
              </div>
            ))}
          </div>
          {resources.filter((row) => row.kind === 'compute').length === 0 ? (
            <ConsoleEmpty title="No servers on this account" hint="A domain or mailbox purchase does not create a server console." />
          ) : null}
        </section>
      ) : null}

      {tab === 'activity' ? (
        <div className="grid lg:grid-cols-3 gap-3">
          <section className="rounded-md border border-hairline bg-ink-surface p-3 space-y-2">
            <h2 className="text-[13px] font-medium">Invoices</h2>
            {(payload?.invoices || []).slice(0, 8).map((row) => (
              <Link key={row.id} href={`/portal/invoice/${row.id}`} className="flex justify-between text-[12px] hover:text-signal">
                <span className="font-mono">{row.number}</span>
                <span>{row.status}</span>
              </Link>
            ))}
            {(payload?.invoices || []).length === 0 ? <p className="text-[12px] text-text-muted-v4">No invoices stored yet.</p> : null}
          </section>
          <section className="rounded-md border border-hairline bg-ink-surface p-3 space-y-2">
            <h2 className="text-[13px] font-medium">Tickets</h2>
            {(payload?.tickets || []).slice(0, 8).map((row) => (
              <Link key={row.id} href={`/portal/support/${row.id}`} className="flex justify-between gap-2 text-[12px] hover:text-signal">
                <span className="truncate">{row.title}</span>
                <span>{row.status}</span>
              </Link>
            ))}
            {(payload?.tickets || []).length === 0 ? <p className="text-[12px] text-text-muted-v4">No tickets stored yet.</p> : null}
          </section>
          <section className="rounded-md border border-hairline bg-ink-surface p-3 space-y-2">
            <h2 className="text-[13px] font-medium">Notifications</h2>
            {(payload?.notifications || []).map((row) => (
              <Link key={row.id} href={row.href} className="block text-[12px] hover:text-signal">
                {row.title}{row.read ? '' : ' · unread'}
              </Link>
            ))}
            {(payload?.notifications || []).length === 0 ? <p className="text-[12px] text-text-muted-v4">No notifications stored yet.</p> : null}
          </section>
        </div>
      ) : null}

      {tab === 'desks' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          <Link href="/portal/service" className="rounded-md border border-hairline p-3 text-sm hover:border-signal">My services</Link>
          <Link href="/portal/domains" className="rounded-md border border-hairline p-3 text-sm hover:border-signal">Domains</Link>
          <Link href="/portal/email" className="rounded-md border border-hairline p-3 text-sm hover:border-signal">Email mailboxes</Link>
          <Link href="/portal/billing" className="rounded-md border border-hairline p-3 text-sm hover:border-signal">Billing</Link>
          {(payload?.desks || []).map((desk) => (
            <Link key={desk.id} href={desk.href} className="rounded-md border border-hairline p-3 text-sm hover:border-signal">
              {desk.name}
            </Link>
          ))}
        </div>
      ) : null}

      <p className="text-[11px] text-text-muted-v4">
        Support: {CONTACT.email.support} · {CONTACT.phone.primary}
      </p>
      <ConsoleChip>Inventory console</ConsoleChip>
    </div>
  );
}
