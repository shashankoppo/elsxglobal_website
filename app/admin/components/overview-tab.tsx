'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { adminFetch } from './admin-fetch';
import { OpsToolsBar } from './ops-tools-bar';
import { DashboardReport } from './dashboard-report';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ADMIN_NAV } from '@/lib/admin/nav';
import { filterAdminNav } from '@/lib/admin/access';
import type { AdminRole } from '@/lib/billing/adminPrivilege';
import {
  RefreshCw, DollarSign, ShoppingCart, Server, CreditCard,
  LifeBuoy, Receipt, Package, Wallet, TrendingDown,
  CheckCircle2, AlertCircle, Cpu,
} from 'lucide-react';
export interface Stats {
  totalRevenue: number;
  totalOrders: number;
  activeServices: number;
  pendingOrders: number;
  openTickets: number;
  unpaidInvoices: number;
  activePlans: number;
  totalTransactions: number;
  // New trend fields
  revenueThisWeek?: number;
  revenueLastWeek?: number;
  revenueTrend?: number;
  ordersThisWeek?: number;
  ordersLastWeek?: number;
  ordersTrend?: number;
  newUsersThisWeek?: number;
  totalUsers?: number;
  revenueByTier?: Record<string, number>;
}

interface DiagnosticsPayload {
  counts: {
    plans: number;
    orders: number;
    services: number;
    nodesTotal: number;
    nodesOnline: number;
    coupons: number;
  };
  backendsConfigured: Record<string, boolean>;
}

export function OverviewTab({ stats, statsError = '', onRefresh, onTab, statusColors, role = 'master' }: {
  stats: Stats | null; statsError?: string; orders: Record<string, unknown>[]; tickets: Record<string, unknown>[];
  onRefresh: () => void; onTab: (t: string) => void; statusColors: Record<string, string>;
  role?: AdminRole;
}) {
  const [diagnostics, setDiagnostics] = useState<DiagnosticsPayload | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const moduleGroups = filterAdminNav(role, ADMIN_NAV);
  const [queue, setQueue] = useState<{
    orders: Array<Record<string, unknown>>;
    tickets: Array<Record<string, unknown>>;
    invoices: Array<Record<string, unknown>>;
    services: Array<Record<string, unknown>>;
    leads: Array<Record<string, unknown>>;
    partnerApplications: Array<Record<string, unknown>>;
    partnerOps: Array<Record<string, unknown>>;
    payments: Array<Record<string, unknown>>;
  } | null>(null);
  const [queueError, setQueueError] = useState('');
  const [diagnosticsError, setDiagnosticsError] = useState('');

  const loadDiagnostics = useCallback(async () => {
    try {
      const res = await adminFetch('system-diagnostics');
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.counts) {
        setDiagnostics(json as DiagnosticsPayload);
        setDiagnosticsError('');
        return;
      }
      setDiagnosticsError((json as { error?: string }).error || 'Diagnostics could not be loaded');
    } catch {
      setDiagnosticsError('Diagnostics could not be loaded');
    }
  }, []);

  const loadQueue = useCallback(async () => {
    try {
      const res = await adminFetch('ops-queue');
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setQueue(json as typeof queue);
        setQueueError('');
        return;
      }
      setQueueError((json as { error?: string }).error || 'Work queue could not be loaded');
    } catch {
      setQueueError('Work queue could not be loaded');
    }
  }, []);

  useEffect(() => {
    loadDiagnostics();
    loadQueue();
  }, [loadDiagnostics, loadQueue]);

  const handleRefreshAll = () => {
    onRefresh();
    loadDiagnostics();
    loadQueue();
    setRefreshKey((k) => k + 1);
  };

  const statCards = [
    {
      label: 'All-time order value',
      value: stats ? `Rs ${stats.totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—',
      icon: DollarSign,
      color: '#10b981',
      bg: 'rgba(16,185,129,0.1)',
      trend: stats?.revenueTrend !== undefined ? `${stats.revenueTrend >= 0 ? '+' : ''}${stats.revenueTrend.toFixed(1)}% WoW` : 'live',
    },
    {
      label: 'Total Orders',
      value: stats?.totalOrders ?? '—',
      icon: ShoppingCart,
      color: '#0ea5e9',
      bg: 'rgba(14,165,233,0.1)',
      trend: stats?.ordersTrend !== undefined ? `${stats.ordersTrend >= 0 ? '+' : ''}${stats.ordersTrend.toFixed(1)}% WoW` : 'live',
    },
    { label: 'Active Services', value: stats?.activeServices ?? '—', icon: Server, color: '#10b981', bg: 'rgba(16,185,129,0.1)', trend: 'DB count' },
    {
      label: 'Pending Orders',
      value: stats?.pendingOrders ?? '—',
      icon: CreditCard,
      color: '#f59e0b',
      bg: 'rgba(245,158,11,0.1)',
      trend: !stats ? '—' : stats.pendingOrders ? 'Needs attention' : 'All clear',
    },
  ];

  const secondaryCards = [
    { label: 'Open Tickets', value: stats?.openTickets ?? '—', icon: LifeBuoy, color: '#0ea5e9', bg: 'rgba(14,165,233,0.1)' },
    { label: 'Unpaid Invoices', value: stats?.unpaidInvoices ?? '—', icon: Receipt, color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
    { label: 'Active Plans', value: stats?.activePlans ?? '—', icon: Package, color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
    { label: 'Transactions', value: stats?.totalTransactions ?? '—', icon: Wallet, color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
  ];

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Operations home"
        description="Work queues first, then live counts from orders, services, tickets, and invoices. Empty queues stay empty."
        breadcrumbs={[{ label: 'Admin' }, { label: 'Overview' }]}
        metrics={[
          { label: 'Pending orders', value: stats?.pendingOrders ?? '—', tone: stats?.pendingOrders ? 'warn' : 'good' },
          { label: 'Open tickets', value: stats?.openTickets ?? '—', tone: stats?.openTickets ? 'warn' : 'good' },
          { label: 'Unpaid invoices', value: stats?.unpaidInvoices ?? '—', tone: stats?.unpaidInvoices ? 'bad' : 'good' },
          { label: 'Active services', value: stats?.activeServices ?? '—' },
          { label: 'All-time order value', value: stats ? `Rs ${stats.totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—' },
        ]}
        actions={
          <button onClick={handleRefreshAll} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted hover:bg-muted/80 text-[13px] font-medium transition-colors">
            <RefreshCw className="h-3.5 w-3.5" />Refresh
          </button>
        }
      />

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Today’s work queue</h2>
          <Link href="/admin/daily-ops/" className="text-[12px] font-medium text-primary hover:underline">Open daily operations →</Link>
        </div>
        {statsError ? (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400 flex items-center justify-between gap-2">
            <span>{statsError}.{stats ? ' Showing the last loaded figures.' : ''}</span>
            <button type="button" className="underline" onClick={handleRefreshAll}>Retry</button>
          </div>
        ) : null}
        {queueError ? (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400 flex items-center justify-between gap-2">
            <span>{queueError}.{queue ? ' Showing the last loaded queue.' : ' Empty cards would hide a failed load.'}</span>
            <button type="button" className="underline" onClick={() => void loadQueue()}>Retry</button>
          </div>
        ) : null}
        {diagnosticsError ? (
          <p className="text-[12px] text-red-400">{diagnosticsError}</p>
        ) : null}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {[
            { title: 'Orders to fulfill', href: '/admin/orders/', rows: queue?.orders || [], label: (r: Record<string, unknown>) => `${r.plan_name || 'Order'} · ${r.status}`, rowHref: (r: Record<string, unknown>) => `/admin/orders/?q=${encodeURIComponent(String(r.id || ''))}` },
            { title: 'Open tickets', href: '/admin/tickets/?status=open', rows: queue?.tickets || [], label: (r: Record<string, unknown>) => `${r.subject || 'Ticket'} · ${r.status}`, rowHref: (r: Record<string, unknown>) => `/admin/tickets/?q=${encodeURIComponent(String(r.subject || r.id || ''))}` },
            { title: 'Services waiting', href: '/admin/services/', rows: queue?.services || [], label: (r: Record<string, unknown>) => `${r.plan_name || 'Service'} · ${r.hostname || r.status}`, rowHref: (r: Record<string, unknown>) => `/admin/services/?q=${encodeURIComponent(String(r.hostname || r.plan_name || r.id || ''))}` },
            { title: 'Unpaid invoices', href: '/admin/invoices/?segment=unpaid', rows: queue?.invoices || [], label: (r: Record<string, unknown>) => `${r.invoice_number || String(r.id || '').slice(0, 8)} · ${r.status}`, rowHref: (r: Record<string, unknown>) => `/admin/invoices/?q=${encodeURIComponent(String(r.invoice_number || r.id || ''))}` },
            { title: 'Pending payments', href: '/admin/payments/?status=pending', rows: queue?.payments || [], label: (r: Record<string, unknown>) => `${r.order_id ? String(r.order_id).slice(0, 8) : 'Payment'} · ${r.status}`, rowHref: (r: Record<string, unknown>) => `/admin/payments/?q=${encodeURIComponent(String(r.order_id || r.id || ''))}` },
            { title: 'New leads', href: '/admin/leads/?status=new', rows: queue?.leads || [], label: (r: Record<string, unknown>) => `${r.full_name || r.work_email || 'Lead'}`, rowHref: (r: Record<string, unknown>) => `/admin/leads/?q=${encodeURIComponent(String(r.work_email || r.full_name || r.id || ''))}` },
            { title: 'Partner applications', href: '/admin/partners/', rows: queue?.partnerApplications || [], label: (r: Record<string, unknown>) => `${r.company_name || 'Application'} · ${r.status}`, rowHref: (r: Record<string, unknown>) => `/admin/partners/?q=${encodeURIComponent(String(r.company_name || r.id || ''))}` },
            { title: 'Partner work items', href: '/admin/partners/', rows: queue?.partnerOps || [], label: (r: Record<string, unknown>) => `${r.title || 'Work item'} · ${r.status}`, rowHref: (r: Record<string, unknown>) => `/admin/partners/?q=${encodeURIComponent(String(r.title || r.id || ''))}` },
          ].map((card) => (
            <article key={card.title} className="rounded-lg border border-border p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12px] font-semibold">{card.title}</h3>
                <Link href={card.href} className="text-[11px] text-primary hover:underline">{queue ? card.rows.length : '—'}</Link>
              </div>
              {!queue && queueError ? (
                <p className="text-[11px] text-red-400">Unavailable</p>
              ) : !queue ? (
                <p className="text-[11px] text-muted-foreground">Loading…</p>
              ) : card.rows.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">Clear</p>
              ) : (
                <ul className="space-y-1">
                  {card.rows.slice(0, 4).map((row) => (
                    <li key={String(row.id)}>
                      <Link href={card.rowHref(row)} className="block text-[11px] text-muted-foreground truncate hover:text-foreground">{card.label(row)}</Link>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </section>

      <details className="rounded-lg border border-border p-3">
        <summary className="cursor-pointer text-sm font-semibold">All desks</summary>
        <div className="mt-3 space-y-4">
          {moduleGroups.map((group) => (
            <div key={group.title}>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-2">{group.title}</p>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {group.items.map((mod) => (
                  <Link key={mod.href} href={mod.href} className="rounded-lg border border-border px-3 py-2 hover:border-primary block">
                    <div className="text-[13px] font-medium">{mod.label}</div>
                    <p className="text-[11px] text-muted-foreground">{mod.manages}</p>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </details>

      <DashboardReport refreshKey={refreshKey} statusColors={statusColors} />

      <h2 className="pt-2 text-sm font-semibold">All-time totals</h2>
      {/* Primary stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map((stat, i) => (
          <div key={stat.label} className="p-4 rounded-lg bg-background border border-border shadow-sm flex flex-col justify-between" style={{ animation: `admin-fade-up 0.4s cubic-bezier(0.16,1,0.3,1) ${i * 0.05}s both` }}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[12px] font-medium text-muted-foreground uppercase tracking-wide">{stat.label}</span>
              <stat.icon className="h-4 w-4" style={{ color: stat.color }} />
            </div>
            <div className="flex items-end justify-between">
              <span className="text-2xl font-semibold tracking-tight text-foreground">{stat.value}</span>
              <div
                className={`flex items-center gap-1 text-[11px] font-medium ${
                  stat.trend.startsWith('-')
                    ? 'text-red-500'
                    : ['All clear', 'live', 'DB count'].includes(stat.trend) ||
                        stat.trend.startsWith('+') ||
                        (stat.trend.endsWith('WoW') && !stat.trend.startsWith('-'))
                      ? 'text-muted-foreground'
                      : 'text-amber-500'
                }`}
              >
                {stat.trend.startsWith('-') ? <TrendingDown className="h-3 w-3" /> : null}
                {stat.trend}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Secondary stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {secondaryCards.map((stat, i) => (
          <div key={stat.label} className="p-3 rounded-lg bg-muted/20 border border-border/50 flex items-center justify-between" style={{ animation: `admin-fade-up 0.4s cubic-bezier(0.16,1,0.3,1) ${(4 + i) * 0.05}s both` }}>
            <div className="flex items-center gap-2.5">
              <stat.icon className="h-4 w-4" style={{ color: stat.color }} />
              <span className="text-[13px] text-muted-foreground">{stat.label}</span>
            </div>
            <span className="text-[15px] font-semibold text-foreground">{stat.value}</span>
          </div>
        ))}
      </div>


      {/* Quick Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button 
          onClick={() => onTab('orders')} 
          className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors ${stats?.pendingOrders ? 'bg-primary/10 text-primary hover:bg-primary/20' : 'bg-muted hover:bg-muted/80'}`}
        >
          Approve Pending ({stats?.pendingOrders ?? 0})
        </button>
        <button 
          onClick={() => onTab('tickets')} 
          className="px-3 py-1.5 rounded-md text-[12px] font-medium bg-muted hover:bg-muted/80 transition-colors"
        >
          Resolve Tickets ({stats?.openTickets ?? 0})
        </button>
        <Link
          href="/admin/services"
          className="px-3 py-1.5 rounded-md text-[12px] font-medium bg-muted hover:bg-muted/80 transition-colors"
        >
          Manual Server Setup
        </Link>
        <Link
          href="/admin/plans"
          className="px-3 py-1.5 rounded-md text-[12px] font-medium bg-muted hover:bg-muted/80 transition-colors"
        >
          Sync Enterprise Catalog
        </Link>
        <Link
          href="/admin/settings-nodes"
          className="px-3 py-1.5 rounded-md text-[12px] font-medium bg-muted hover:bg-muted/80 transition-colors"
        >
          Nodes ({diagnostics ? `${diagnostics.counts.nodesOnline}/${diagnostics.counts.nodesTotal}` : '—'})
        </Link>
        <Link
          href="/admin/daily-ops/?tab=renewals"
          className="px-3 py-1.5 rounded-md text-[12px] font-medium bg-muted hover:bg-muted/80 transition-colors"
        >
          Renewals
        </Link>
        <Link
          href="/admin/daily-ops/?tab=controls"
          className="px-3 py-1.5 rounded-md text-[12px] font-medium bg-muted hover:bg-muted/80 transition-colors"
        >
          Jobs &amp; controls
        </Link>
        <Link href="/admin/logs/" className="px-3 py-1.5 rounded-md text-[12px] font-medium bg-muted hover:bg-muted/80 transition-colors">Logs</Link>
        <Link href="/admin/domains/" className="px-3 py-1.5 rounded-md text-[12px] font-medium bg-muted hover:bg-muted/80 transition-colors">Domains</Link>
      </div>
      <details className="rounded-lg border border-border p-3">
        <summary className="cursor-pointer text-[12.5px] font-medium">Operations tools</summary>
        <div className="mt-3"><OpsToolsBar /></div>
      </details>

      {/* Backend Infrastructure Readiness Matrix */}
      {diagnostics && (
        <div className="rounded-lg bg-background border border-border shadow-sm p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-primary" />
              <h2 className="text-[14px] font-semibold text-foreground">Adapter credentials present (not live health)</h2>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span>Catalog: <strong className="text-foreground">{diagnostics.counts.plans}</strong> plans</span>
              <span>Nodes: <strong className="text-foreground">{diagnostics.counts.nodesOnline}/{diagnostics.counts.nodesTotal}</strong> online</span>
              <span>Services: <strong className="text-foreground">{diagnostics.counts.services}</strong></span>
              <Link href="/admin/settings-provisioning" className="text-primary font-medium hover:underline">Configure &amp; Probe &rarr;</Link>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
            {Object.entries(diagnostics.backendsConfigured).map(([key, ok]) => (
              <Link
                key={key}
                href="/admin/settings-provisioning"
                className={`flex items-center justify-between px-2.5 py-2 rounded-md border text-[11px] font-medium transition-colors ${
                  ok
                    ? 'bg-emerald-500/5 border-emerald-500/25 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10'
                    : 'bg-muted/30 border-border/60 text-muted-foreground hover:bg-muted/50'
                }`}
              >
                <span className="uppercase tracking-wider truncate">{key}</span>
                {ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <AlertCircle className="h-3.5 w-3.5 shrink-0 opacity-60" />}
              </Link>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
