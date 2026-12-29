'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { CONTACT } from '@/lib/contact';
import { ConsolePageHeader, ConsoleChip } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { formatPaise } from '@/lib/i18n';
import {
  filterOpsResources,
  manageActionsFor,
  opsKindCounts,
  relatedOpsResources,
  type OpsHealth,
  type OpsNextAction,
  type OpsResource,
  type OpsTopologyNode,
} from '@/lib/portal/opsConsole';
import { Loader2, RefreshCw } from 'lucide-react';

type ConsoleTab = 'overview' | 'inventory' | 'analytics' | 'manage' | 'access' | 'activity' | 'desks';

type ConsolePayload = {
  resources: OpsResource[];
  desks: Array<{ id: string; name: string; href: string }>;
  invoices: Array<{ id: string; number: string; status: string; createdAt?: string }>;
  tickets: Array<{ id: string; title: string; status: string; createdAt?: string }>;
  notifications: Array<{ id: string; title: string; href: string; read: boolean }>;
  nextActions: OpsNextAction[];
  health?: OpsHealth;
  topology?: OpsTopologyNode[];
  usage?: {
    available: boolean;
    days: number;
    recordCount: number;
    totalPaise: number;
    uninvoicedPaise: number;
    products: Array<{ productType: string; label: string; records: number; amountPaise: number; coverage: string }>;
  };
};

const STATUS_FILTERS = [
  { id: 'all', label: 'All statuses' },
  { id: 'active', label: 'Ready' },
  { id: 'pending', label: 'Waiting' },
  { id: 'attention', label: 'Needs attention' },
] as const;

function statusTone(status: string) {
  const value = status.toLowerCase();
  if (value === 'active' || value === 'running' || value === 'recorded' || value === 'used') return 'text-good';
  if (/pending|provisioning|awaiting/.test(value)) return 'text-warn';
  if (value === 'suspended' || value === 'stopped' || value === 'failed') return 'text-bad';
  return 'text-text-secondary-v4';
}

export default function OperationsConsolePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payload, setPayload] = useState<ConsolePayload | null>(null);
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [group, setGroup] = useState('All');
  const [status, setStatus] = useState('all');
  const [tab, setTab] = useState<ConsoleTab>('overview');
  const [selectedId, setSelectedId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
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

  useEffect(() => {
    void load();
  }, [load]);

  const resources = useMemo(() => payload?.resources || [], [payload]);
  const groups = useMemo(() => ['All', ...Array.from(new Set(resources.map((row) => row.group)))], [resources]);
  const visible = useMemo(
    () => filterOpsResources(resources, { group, status, query }),
    [resources, group, status, query],
  );
  const selected = visible.find((row) => row.id === selectedId) || visible[0] || null;
  const related = relatedOpsResources(resources, selected);
  const health = payload?.health;
  const topology = payload?.topology || [];
  const kinds = opsKindCounts(resources);
  const usage = payload?.usage;
  const usageMax = Math.max(1, ...(usage?.products.map((row) => row.amountPaise) || [0]));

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
        description="One signed-in home for every product on this account. Overview, inventory, analytics, and manage actions use stored rows only. Empty meters stay empty."
        breadcrumbs={[{ href: '/portal', label: 'Portal' }, { label: 'Console' }]}
        actions={
          <>
            <Link href="/portal/dashboard" className="console-btn">Dashboard</Link>
            <Link href="/portal/usage" className="console-btn">Usage explorer</Link>
            <ConsoleBtn onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
          </>
        }
        metrics={[
          { label: 'Resources', value: resources.length, tone: 'signal' },
          { label: 'Ready', value: health?.active ?? 0, tone: 'good' },
          { label: 'Waiting', value: health?.pending ?? 0, tone: (health?.pending || 0) > 0 ? 'warn' : 'default' },
          { label: 'Attention', value: health?.suspended ?? 0, tone: (health?.suspended || 0) > 0 ? 'bad' : 'default' },
        ]}
      />

      <ConsoleTabs
        items={[
          { label: 'Overview', active: tab === 'overview', onClick: () => setTab('overview') },
          { label: 'Inventory', active: tab === 'inventory', onClick: () => setTab('inventory') },
          { label: 'Analytics', active: tab === 'analytics', onClick: () => setTab('analytics') },
          { label: 'Manage', active: tab === 'manage', onClick: () => setTab('manage') },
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

      {tab === 'overview' ? (
        <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-3">
          <section className="rounded-md border border-hairline bg-ink-surface p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Account health</h2>
              <button type="button" className="text-[12px] text-signal" onClick={() => setTab('inventory')}>
                Open inventory
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { label: 'Total', value: health?.total ?? 0 },
                { label: 'Ready', value: health?.active ?? 0 },
                { label: 'Waiting', value: health?.pending ?? 0 },
                { label: 'Attention', value: health?.suspended ?? 0 },
              ].map((card) => (
                <div key={card.label} className="rounded-md border border-hairline p-3">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4">{card.label}</p>
                  <p className="text-2xl font-semibold mt-1">{card.value}</p>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-wider text-text-muted-v4">What this account owns</p>
              {kinds.length === 0 ? (
                <p className="text-[12px] text-text-muted-v4">No owned resources yet. Order from the catalog after sign-in.</p>
              ) : (
                kinds.map((row) => (
                  <div key={row.kind} className="space-y-1">
                    <div className="flex justify-between text-[12px]">
                      <span>{row.label}</span>
                      <span>{row.count}</span>
                    </div>
                    <div className="h-1.5 rounded bg-hairline overflow-hidden">
                      <div
                        className="h-full bg-signal"
                        style={{ width: `${Math.max(8, Math.round((row.count / Math.max(1, resources.length)) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
          <section className="rounded-md border border-hairline bg-ink-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Names that share products</h2>
              <span className="text-[11px] text-text-muted-v4">Grouped by hostname</span>
            </div>
            {topology.length === 0 ? (
              <p className="text-[12px] text-text-muted-v4">Topology appears after a server, domain, or mailbox is saved.</p>
            ) : (
              topology.slice(0, 6).map((node) => (
                <div key={node.key} className="rounded-md border border-hairline p-2 space-y-1">
                  <p className="text-[12px] font-medium font-mono">{node.label}</p>
                  <div className="flex flex-wrap gap-1">
                    {node.resources.map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        className="rounded border border-hairline px-2 py-0.5 text-[11px] hover:border-signal"
                        onClick={() => {
                          setSelectedId(row.id);
                          setTab('manage');
                        }}
                      >
                        {row.group}: {row.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>
          <section className="lg:col-span-2 rounded-md border border-hairline bg-ink-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Stored usage · last 30 days</h2>
              <Link href="/portal/usage" className="text-[12px] text-signal">Open explorer</Link>
            </div>
            {!usage?.available ? (
              <p className="text-[12px] text-text-muted-v4">Usage records could not be loaded. Inventory above is independent of meters.</p>
            ) : usage.recordCount === 0 ? (
              <p className="text-[12px] text-text-muted-v4">No metered usage is stored for this window. Empty meters stay empty. Pages, KV, and queues are not metered.</p>
            ) : (
              <div className="space-y-2">
                <p className="text-[12px] text-text-secondary-v4">
                  {usage.recordCount} records · {formatPaise(usage.totalPaise)} metered · {formatPaise(usage.uninvoicedPaise)} uninvoiced
                </p>
                {usage.products.slice(0, 8).map((row) => (
                  <div key={row.productType} className="space-y-1">
                    <div className="flex justify-between text-[12px] gap-2">
                      <span>{row.label}</span>
                      <span className="font-mono">{formatPaise(row.amountPaise)} · {row.records}</span>
                    </div>
                    <div className="h-1.5 rounded bg-hairline overflow-hidden">
                      <div className="h-full bg-signal" style={{ width: `${Math.max(6, Math.round((row.amountPaise / usageMax) * 100))}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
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
            <ConsoleToolbar search={query} onSearchChange={setQuery} searchPlaceholder="Search hostname, IP, plan, desk…">
              {STATUS_FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatus(item.id)}
                  className={`rounded border px-2 py-1 text-[11px] ${status === item.id ? 'border-signal text-signal' : 'border-hairline text-text-secondary-v4'}`}
                >
                  {item.label}
                </button>
              ))}
            </ConsoleToolbar>
            {visible.length === 0 ? (
              <ConsoleEmpty title="No matching resources" hint="Clear the search or status filter, or order the product this account still needs." />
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
                        <td className={`py-2 pr-2 ${statusTone(row.status)}`}>{row.status}</td>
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
                  {manageActionsFor(selected).slice(0, 4).map((action) => (
                    <Link key={action.label} href={action.href} className="console-btn">{action.label}</Link>
                  ))}
                </div>
                <button type="button" className="text-[12px] text-signal" onClick={() => setTab('manage')}>
                  Open manage actions
                </button>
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

      {tab === 'analytics' ? (
        <div className="grid lg:grid-cols-2 gap-3">
          <section className="rounded-md border border-hairline bg-ink-surface p-4 space-y-3">
            <h2 className="text-sm font-semibold">Metered usage</h2>
            <p className="text-[12px] text-text-secondary-v4">
              Totals come from stored usage rows. CPU, CDN hit rate, and WAF blocks are not invented here.
            </p>
            {!usage?.available ? (
              <ConsoleEmpty title="Usage unavailable" hint="Retry refresh, or open the usage explorer." />
            ) : usage.recordCount === 0 ? (
              <ConsoleEmpty title="No stored usage" hint="A quiet window is a real empty result, not a simulated graph." />
            ) : (
              <div className="space-y-2">
                {usage.products.map((row) => (
                  <div key={row.productType} className="flex justify-between text-[12px] border-t border-hairline py-2">
                    <span>{row.label}</span>
                    <span className="font-mono">{formatPaise(row.amountPaise)} · {row.records} rows</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Link href="/portal/usage" className="console-btn" data-variant="primary">Usage explorer</Link>
              <Link href="/portal/billing" className="console-btn">Billing</Link>
            </div>
          </section>
          <section className="rounded-md border border-hairline bg-ink-surface p-4 space-y-3">
            <h2 className="text-sm font-semibold">Site analytics</h2>
            <p className="text-[12px] text-text-secondary-v4">
              VaultAnalytics counts stored events for sites on this account. Create a write key on the analytics desk.
            </p>
            {resources.filter((row) => row.kind === 'analytics').length === 0 ? (
              <ConsoleEmpty title="No analytics sites" hint="Add a site after analytics is licensed on this account." />
            ) : (
              resources.filter((row) => row.kind === 'analytics').map((row) => (
                <Link key={row.id} href="/portal/analytics" className="block text-[12px] hover:text-signal">
                  {row.name} · {row.status}
                </Link>
              ))
            )}
            <Link href="/portal/analytics" className="console-btn">Open analytics desk</Link>
          </section>
        </div>
      ) : null}

      {tab === 'manage' ? (
        <div className="grid lg:grid-cols-[1fr_280px] gap-3">
          <section className="rounded-md border border-hairline bg-ink-surface p-4 space-y-3">
            <ConsoleToolbar search={query} onSearchChange={setQuery} searchPlaceholder="Find a resource to manage…" />
            {visible.length === 0 ? (
              <ConsoleEmpty title="Nothing to manage" hint="Buy a product or clear the current filter." />
            ) : (
              visible.map((row) => (
                <div key={row.id} className={`rounded-md border p-3 space-y-2 ${selected?.id === row.id ? 'border-signal' : 'border-hairline'}`}>
                  <button type="button" className="w-full text-left" onClick={() => setSelectedId(row.id)}>
                    <p className="text-sm font-medium">{row.name}</p>
                    <p className="text-[12px] text-text-muted-v4">{row.group} · {row.status}</p>
                  </button>
                  <div className="flex flex-wrap gap-2">
                    {manageActionsFor(row).map((action) => (
                      <Link key={`${row.id}-${action.label}`} href={action.href} className="console-btn">
                        {action.label}
                      </Link>
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>
          <aside className="rounded-md border border-hairline bg-ink-surface p-3 space-y-2">
            <p className="text-[10px] uppercase tracking-wider text-text-muted-v4">How management works</p>
            <p className="text-[12px] text-text-secondary-v4">
              Destructive host actions stay on the service desk. This console points you to the right desk with the current resource selected.
            </p>
            <Link href="/portal/service" className="block text-[12px] text-signal">My services</Link>
            <Link href="/portal/domains" className="block text-[12px] text-signal">Domains</Link>
            <Link href="/portal/email" className="block text-[12px] text-signal">Mailboxes</Link>
            <Link href="/portal/support" className="block text-[12px] text-signal">Support</Link>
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
          <Link href="/portal/usage" className="rounded-md border border-hairline p-3 text-sm hover:border-signal">Usage & cost</Link>
          <Link href="/portal/analytics" className="rounded-md border border-hairline p-3 text-sm hover:border-signal">Analytics</Link>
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
      <ConsoleChip>Operations console</ConsoleChip>
    </div>
  );
}
