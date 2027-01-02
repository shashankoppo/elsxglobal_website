'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { ProvisioningTracker } from '@/components/portal/provisioning-tracker';
import { DeskBarChart } from '@/components/portal/DeskBarChart';
import { SkeletonCard } from '@/components/ui/skeleton-loaders';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { bucketCountsByDay, bucketSumsByDay } from '@/lib/portal/desk-series';
import {
  Server, Power, Terminal, Zap, Calendar, Download, FileText,
  ArrowRight, Activity, Shield, Clock, Plus, Globe, CheckCircle2, Layers
} from 'lucide-react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { fadeUp, stagger, useScrollReveal } from '@/lib/animations';
import { CUSTOMER_SERVICE_LIST_SELECT } from '@/lib/portal/customerServiceSelect';
import { ConsoleDisclosure } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

const DESK_WORKFLOW_ID = 'overview';

function statusLabel(status: string | undefined) {
  if (!status) return 'Not started';
  if (status === 'pending_provisioning' || status === 'pending' || status === 'awaiting_setup') return 'Waiting for server details';
  if (status === 'active') return 'Ready';
  return status.replace(/_/g, ' ');
}

function AccountSetup({
  services,
  invoices,
  openTickets,
}: {
  services: Array<Record<string, unknown>>;
  invoices: Array<Record<string, unknown>>;
  openTickets: number;
}) {
  const primary = services[0];
  const ip = primary ? String(primary.ip_address || '') : '';
  const host = primary ? String(primary.hostname || primary.domain || '') : '';
  const os = primary ? String(primary.os_template || '') : '';
  const consoleUrl = primary ? String(primary.web_console_url || '') : '';
  const invoice = invoices[0];
  const rows = [
    { label: 'Plan', value: primary ? String(primary.plan_name || 'Hosting plan') : 'No purchase yet' },
    { label: 'Setup', value: primary ? statusLabel(String(primary.setup_status || primary.status || '')) : 'Choose a plan' },
    { label: 'Hostname', value: host && host !== 'Awaiting activation' ? host : 'Assigned after approval' },
    { label: 'Static IPv4', value: ip || 'Not included — optional add-on' },
    { label: 'Operating system', value: os || 'Chosen when the server is saved' },
    { label: 'Browser console', value: consoleUrl ? 'Ready on the server page' : 'Opens from the server page' },
    { label: 'Latest invoice', value: invoice ? String(invoice.status || 'recorded') : 'None yet' },
    { label: 'Open tickets', value: String(openTickets) },
  ];

  return (
    <div className="v4-panel p-4 sm:p-6 border-hairline">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-text-primary-v4">Server configuration</h2>
          <p className="text-sm text-text-secondary-v4 mt-1">
            {ip
              ? 'These are the details saved for your server. Open the service to copy SSH or the console link.'
              : 'A static IPv4 is optional. Open the browser console from the server page with the login and password saved on the order.'}
          </p>
        </div>
        {primary && (
          <Link href={`/portal/service/${primary.id}`} className="text-sm text-signal inline-flex items-center gap-1">
            Open this server <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {rows.map((row) => (
          <div key={row.label} className="rounded-xl border border-hairline bg-ink-surface/60 p-3 min-h-[88px]">
            <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold">{row.label}</p>
            <p className="mt-2 text-sm font-semibold text-text-primary-v4 break-words">{row.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PortalDashboardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = searchParams.get('tab') || 'overview';
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [services, setServices] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [usageRows, setUsageRows] = useState<Array<{ created_at?: string | null; quantity?: number | null }>>([]);
  const [recentEvents, setRecentEvents] = useState<Array<{ created_at?: string | null; outcome?: string | null }>>([]);
  const [loadError, setLoadError] = useState('');

  const loadAccount = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    const supabase = createClient();
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) {
      router.replace('/portal/login?redirect=%2Fportal%2Fdashboard%2F');
      return;
    }
    setUser({ id: authData.user.id, email: authData.user.email || '' });

    let s, inv, t;
    try {
      const purchasesRes = await fetch('/api/portal/purchases');
      const purchases = purchasesRes.ok ? await purchasesRes.json().catch(() => ({})) : {};
      [s, inv, t] = await Promise.all([
        Array.isArray(purchases.services)
          ? Promise.resolve({ data: purchases.services })
          : supabase.from('hosting_services').select(CUSTOMER_SERVICE_LIST_SELECT).eq('user_id', authData.user.id).order('created_at', { ascending: false }).limit(20),
        Array.isArray(purchases.invoices)
          ? Promise.resolve({ data: purchases.invoices })
          : supabase.from('hosting_invoices').select('*').eq('user_id', authData.user.id).order('created_at', { ascending: false }).limit(5),
        fetch('/api/portal/support').then(async (res) => {
          const json = res.ok ? await res.json().catch(() => ({})) : {};
          const tickets = Array.isArray(json.data?.tickets) ? json.data.tickets : Array.isArray(json.tickets) ? json.tickets : [];
          return { data: tickets.slice(0, 5) };
        }),
      ]);
      const [usageRes, recentRes] = await Promise.all([
        fetch('/api/portal/usage/explorer?days=30', { cache: 'no-store' }),
        fetch('/api/sync/recent?limit=100', { cache: 'no-store' }),
      ]);
      const usageJson = usageRes.ok ? await usageRes.json().catch(() => null) : null;
      const recentJson = recentRes.ok ? await recentRes.json().catch(() => null) : null;
      setUsageRows(Array.isArray(usageJson?.data?.records) ? usageJson.data.records : []);
      setRecentEvents(Array.isArray(recentJson?.data?.events) ? recentJson.data.events : []);
      const openOrders = Array.isArray(purchases.orders) ? purchases.orders : [];
      const serviceOrderIds = new Set((s.data || []).map((row: { order_id?: string }) => row.order_id).filter(Boolean));
      const orderCards = (openOrders as Array<{ id: string; status: string; plan_name: string; domain?: string; created_at: string }>)
        .filter((o) => !serviceOrderIds.has(o.id) && !['cancelled', 'refunded'].includes(o.status))
        .map((o) => ({
          id: o.id,
          plan_name: o.plan_name,
          status: o.status,
          domain: o.domain || 'Awaiting activation',
          created_at: o.created_at,
        }));
      s = { data: [...orderCards, ...(s.data || [])] };
      if ((!purchasesRes.ok || purchases.warning) && !(s.data || []).length && !(inv.data || []).length) {
        setLoadError('Dashboard records could not be loaded.');
      } else {
        setLoadError('');
      }
    } catch (err) {
      console.error('Failed to fetch dashboard data:', err);
      setLoadError('Dashboard records could not be loaded.');
      s = { data: [] };
      inv = { data: [] };
      t = { data: [] };
      setUsageRows([]);
      setRecentEvents([]);
    }
    setServices(s.data || []);
    setInvoices(inv.data || []);
    setTickets(t.data || []);
    setLoading(false);
  }, [router]);

  useDeskSync({ path: '/portal/dashboard', onRemoteChange: () => void loadAccount({ silent: true }) });

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 animate-pulse rounded-xl bg-muted/40" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </div>
      </div>
    );
  }

  const activeServices = services.filter((s) => s.status === 'active').length;
  const pendingServices = services.filter((s) => s.status === 'pending_provisioning' || s.status === 'pending');
  const openTickets = tickets.filter((t) => t.status === 'open' || t.status === 'pending').length;

  return (
    <motion.div 
      initial="hidden" 
      animate="visible" 
      variants={stagger} 
      className="space-y-8"
    >
      {/* Header with Glassmorphism */}
      <motion.div variants={fadeUp} className="relative overflow-hidden rounded-2xl sm:rounded-3xl v4-panel p-5 sm:p-8 border-signal/20 bg-gradient-to-br from-ink-surface to-background/50">
        <div className="absolute top-0 right-0 p-12 opacity-10 pointer-events-none">
          <Shield className="w-64 h-64 text-signal" />
        </div>
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span
                className={`w-2 h-2 rounded-full ${pendingServices.length > 0 ? 'bg-warn animate-pulse' : 'bg-good animate-pulse'}`}
              />
              <span
                className={`text-xs font-semibold uppercase tracking-wider ${
                  pendingServices.length > 0 ? 'text-warn' : 'text-good'
                }`}
              >
                {pendingServices.length > 0
                  ? `${pendingServices.length} waiting for credentials`
                  : 'Account ready'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight v4-display text-text-primary-v4 mb-2">
              Welcome back, <span className="text-signal">{user?.email?.split('@')[0] || 'User'}</span>
            </h1>
            <p className="text-sm sm:text-base text-text-secondary-v4 max-w-xl">
              Open a service to see delivery status, credentials after staff handoff, invoices, and support. New capacity is ordered from the catalog and provisioned after payment.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <Link href="/portal/console" className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm whitespace-nowrap group w-full sm:w-auto">
              Open operations console
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost" className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-hairline text-sm whitespace-nowrap w-full sm:w-auto">
              <Plus className="h-4 w-4" /> Deploy Server
            </Link>
          </div>
        </div>
      </motion.div>

      {loadError ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-error">{loadError} Live account rows are hidden until this load succeeds.</p>
          <button type="button" className="console-btn" onClick={() => void loadAccount()}>
            Retry
          </button>
        </div>
      ) : null}

      {tab === 'records' || tab === 'events' || tab === 'settings' ? (
        <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-text-primary-v4">
            {tab === 'records' ? 'Account records' : tab === 'events' ? 'Recent events' : 'Account settings'}
          </h2>
          {tab === 'records' ? (
            <ul className="space-y-2 text-sm">
              {services.map((row) => (
                <li key={row.id}>
                  <Link href={`/portal/service/${row.id}`} className="text-signal hover:underline">
                    {row.plan_name || row.name || row.id}
                  </Link>
                </li>
              ))}
              {services.length === 0 ? <li className="text-text-muted-v4">No services on this account yet.</li> : null}
            </ul>
          ) : null}
          {tab === 'events' ? (
            <ul className="space-y-2 text-sm">
              {recentEvents.map((row, index) => (
                <li key={`${row.created_at || 'event'}-${index}`} className="text-text-secondary-v4">
                  {row.created_at || 'Unknown time'} · {row.outcome || 'recorded'}
                </li>
              ))}
              {recentEvents.length === 0 ? <li className="text-text-muted-v4">No recent desk events.</li> : null}
            </ul>
          ) : null}
          {tab === 'settings' ? (
            <div className="flex flex-wrap gap-2 text-sm">
              <Link href="/portal/account/preferences" className="console-btn">Preferences</Link>
              <Link href="/portal/notifications" className="console-btn">Notifications</Link>
              <Link href="/portal/billing" className="console-btn">Billing</Link>
            </div>
          ) : null}
        </div>
      ) : null}

      <ProviderStatusBanner
        connected={!loadError}
        provider="Account records"
        detail="Overview reads purchases, invoices, tickets, usage meters, and recent desk events."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Active services" value={loadError ? null : activeServices} />
        <HonestMeter label="Invoices" value={loadError ? null : invoices.length} />
        <HonestMeter label="Open tickets" value={loadError ? null : openTickets} />
        <HonestMeter label="Usage rows" value={loadError ? null : usageRows.length} />
      </div>

      <motion.div variants={fadeUp} className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {[
          ['/portal/console', 'Console'],
          ['/portal/service', 'Services'],
          ['/portal/billing', 'Billing'],
          ['/portal/support', 'Support'],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="rounded-xl border border-hairline px-3 py-3 text-sm font-medium hover:border-signal">
            {label}
          </Link>
        ))}
      </motion.div>
      <motion.div variants={fadeUp}>
        <ConsoleDisclosure title="More account pages">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {[
              ['/portal/domains', 'Domains'],
              ['/portal/email', 'Email'],
              ['/portal/organization', 'Organization'],
              ['/portal/company', 'Company seats'],
              ['/portal/access', 'Access'],
              ['/portal/usage', 'Usage'],
              ['/portal/analytics', 'Analytics'],
              ['/portal/account/tagged-resources', 'Tagged resources'],
            ].map(([href, label]) => (
              <Link key={href} href={href} className="rounded-xl border border-hairline px-3 py-3 text-sm font-medium hover:border-signal">
                {label}
              </Link>
            ))}
          </div>
        </ConsoleDisclosure>
      </motion.div>

      {/* Honest post-payment status — no fake deploy timer */}
      {pendingServices.length > 0 && (
        <motion.div variants={fadeUp} className="mb-8">
          <ProvisioningTracker
            pendingCount={pendingServices.length}
            hasReadyService={services.some((s) => Boolean(s.ip_address))}
          />
        </motion.div>
      )}

      {/* Premium Stat Cards: grid-cols-2 lg:grid-cols-4 */}
      <motion.div variants={fadeUp} className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Active Services', value: activeServices, icon: Server, color: 'text-signal', glow: 'shadow-[0_0_20px_rgba(0,255,204,0.1)]' },
          { label: 'Total Invoices', value: invoices.length, icon: Activity, color: 'text-blue-400', glow: 'shadow-[0_0_20px_rgba(96,165,250,0.1)]' },
          { label: 'Open Tickets', value: openTickets, icon: Clock, color: 'text-warn', glow: 'shadow-[0_0_20px_rgba(251,191,36,0.1)]' },
          { label: 'Current plan', value: services[0]?.plan_name || 'None yet', icon: Shield, color: 'text-purple-400', glow: 'shadow-[0_0_20px_rgba(192,132,252,0.1)]' },
        ].map((stat, i) => (
          <div key={stat.label} className={`relative overflow-hidden liquid-glass-card rounded-2xl p-4 sm:p-6 border-hairline hover:border-hairline-2 transition-all ${stat.glow}`}>
            <div className="absolute -right-4 -top-4 opacity-[0.03] group-hover:opacity-10 transition-opacity">
              <stat.icon className="h-20 w-20 sm:h-24 sm:w-24" />
            </div>
            <stat.icon className={`h-5 w-5 sm:h-6 sm:w-6 ${stat.color} mb-3 sm:mb-4`} />
            <p className="text-2xl sm:text-4xl font-bold capitalize v4-display tracking-tight text-text-primary-v4 mb-1 truncate">{stat.value}</p>
            <p className="text-xs sm:text-sm text-text-muted-v4 uppercase tracking-wider font-semibold truncate">{stat.label}</p>
          </div>
        ))}
      </motion.div>

      <motion.div variants={fadeUp}>
        <AccountSetup services={services} invoices={invoices} openTickets={openTickets} />
      </motion.div>

      <motion.div variants={fadeUp}>
        <ConsoleDisclosure title="Activity charts">
          <div className="grid gap-3 lg:grid-cols-3">
            <DeskBarChart
              title="Usage quantity by day"
              points={bucketSumsByDay(usageRows)}
              emptyHint="Empty stays empty until a meter writer records usage."
            />
            <DeskBarChart
              title="Desk events by day"
              points={bucketCountsByDay(recentEvents, { failed: (row) => /fail|error|deny/i.test(String(row.outcome || '')) })}
              emptyHint="Empty stays empty until a desk writes a dated event."
            />
            <DeskBarChart
              title="Invoices by day"
              points={bucketCountsByDay(invoices)}
              emptyHint="Empty stays empty until an invoice is recorded."
            />
          </div>
        </ConsoleDisclosure>
      </motion.div>

      {/* Quick Actions */}
      <motion.div variants={fadeUp}>
        <h2 className="text-lg font-semibold text-text-primary-v4 mb-4 flex items-center gap-2">
          <Zap className="h-5 w-5 text-signal" /> Quick Actions
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {(services.some((s) => s.ip_address)
            ? [
                { id: 'reboot', label: 'Reboot Server', icon: Power, color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20' },
                { id: 'ssh', label: 'Access SSH Console', icon: Terminal, color: 'text-signal', bg: 'bg-signal/10 border-signal/20' },
                { id: 'deploy', label: 'Install on a server', icon: Globe, color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/20' },
                { id: 'modules', label: 'Enable modules', icon: Layers, color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20' },
              ]
            : [
                { id: 'service', label: 'Open server details', icon: Server, color: 'text-signal', bg: 'bg-signal/10 border-signal/20' },
                { id: 'support', label: 'Ask support for the IP', icon: Clock, color: 'text-warn', bg: 'bg-warn/10 border-warn/20' },
                { id: 'modules', label: 'Enable modules', icon: Layers, color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20' },
                { id: 'billing', label: 'Invoices and GST', icon: Activity, color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/20' },
              ]
          ).map((action) => (
            <Link
              key={action.id}
              href={
                action.id === 'deploy' ? '/portal/deploy'
                : action.id === 'modules' ? '/portal/marketplace'
                : action.id === 'support' ? '/portal/support'
                : action.id === 'kb' ? '/vaulthost/kb/access-your-vps'
                : action.id === 'billing' ? '/portal/billing'
                : action.id === 'service' ? (services[0] ? `/portal/service/${services[0].id}` : '/portal/service')
                : action.id === 'ssh' && services.length === 1
                  ? `/portal/service/${services[0].id}/console`
                : action.id === 'ssh'
                  ? '/portal/service'
                : services.length === 1 ? `/portal/service/${services[0].id}` : '/portal/service'
              }
              className="group liquid-glass-card rounded-2xl p-4 sm:p-5 text-left hover:border-signal/30 transition-all flex flex-col hover:-translate-y-1"
            >
              <div className={`flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl ${action.bg} border mb-3 sm:mb-4 group-hover:scale-110 transition-transform`}>
                <action.icon className={`h-5 w-5 sm:h-6 sm:w-6 ${action.color}`} />
              </div>
              <p className="text-xs sm:text-sm font-semibold text-text-primary-v4 group-hover:text-signal transition-colors">{action.label}</p>
            </Link>
          ))}
        </div>
      </motion.div>

      {/* Services + Recent Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div variants={fadeUp} className="v4-panel p-4 sm:p-6 border-hairline min-w-0">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-hairline">
            <h2 className="text-lg font-semibold text-text-primary-v4 flex items-center gap-2">
              <Server className="h-5 w-5 text-signal" /> Your Services
            </h2>
            <Link href="/portal/service" className="text-sm text-signal hover:underline flex items-center gap-1">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {services.length === 0 ? (
            <div className="text-center py-10 px-4 rounded-xl bg-ink-surface/50 border border-dashed border-hairline">
              <Server className="h-12 w-12 text-text-muted-v4 mx-auto mb-4" />
              <p className="text-text-secondary-v4 mb-4">No active services running in this region.</p>
              <Link href="/vaulthost" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium">
                Deploy Server <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {services.slice(0, 5).map((s) => (
                <Link key={s.id} href={`/portal/service/${s.id}`} className="group flex items-center justify-between text-sm hover:bg-ink-surface p-2.5 sm:p-3 rounded-xl border border-transparent hover:border-hairline transition-all gap-2">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-background flex items-center justify-center border border-hairline shadow-sm shrink-0">
                      <Globe className="h-4 w-4 sm:h-5 sm:w-5 text-text-secondary-v4 group-hover:text-signal transition-colors" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-text-primary-v4 truncate text-xs sm:text-sm">{s.plan_name || s.name || 'Hosting Plan'}</p>
                      <p className="text-[11px] sm:text-xs text-text-muted-v4 truncate">{s.domain || 'Unconfigured Domain'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    <span className={`text-[10px] sm:text-xs px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full font-medium whitespace-nowrap ${
                      s.status === 'active' ? 'bg-good/10 text-good border border-good/20' 
                      : s.status === 'failed' ? 'bg-error/10 text-error border border-error/20'
                      : s.status === 'suspended' ? 'bg-warn/10 text-warn border border-warn/20' 
                      : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                    }`}>
                      {s.status === 'pending_provisioning' || s.status === 'pending'
                        ? 'Waiting for credentials'
                        : s.status}
                    </span>
                    <ArrowRight className="h-4 w-4 text-text-muted-v4 opacity-0 group-hover:opacity-100 group-hover:text-signal transition-all -ml-2 group-hover:ml-0" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </motion.div>

        <motion.div variants={fadeUp} className="v4-panel p-4 sm:p-6 border-hairline min-w-0">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-hairline">
            <h2 className="text-lg font-semibold text-text-primary-v4 flex items-center gap-2">
              <Activity className="h-5 w-5 text-blue-400" /> Recent Transactions
            </h2>
            <Link href="/portal/invoice" className="text-sm text-signal hover:underline flex items-center gap-1">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {invoices.length === 0 ? (
            <div className="text-center py-10 px-4 rounded-xl bg-ink-surface/50 border border-dashed border-hairline">
              <Activity className="h-12 w-12 text-text-muted-v4 mx-auto mb-4" />
              <p className="text-text-secondary-v4 mb-4">No billing history found.</p>
              <Link href="/vaulthost/pricing" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium">
                Browse Plans
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {invoices.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between text-sm hover:bg-ink-surface p-2.5 sm:p-3 rounded-xl border border-transparent hover:border-hairline transition-all gap-2">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-background flex items-center justify-center border border-hairline shrink-0">
                      <CheckCircle2 className={`h-4 w-4 sm:h-5 sm:w-5 ${inv.status === 'paid' ? 'text-good' : 'text-warn'}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-text-primary-v4 truncate text-xs sm:text-sm">{inv.hosting_orders?.plan_name || inv.invoice_number || 'Service Order'}</p>
                      <p className="text-[11px] sm:text-xs text-text-muted-v4 truncate">{new Date(inv.created_at).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 sm:gap-4 shrink-0">
                    <span className={`text-[10px] sm:text-xs px-2.5 sm:px-3 py-0.5 sm:py-1 font-medium rounded-full whitespace-nowrap ${
                      inv.status === 'paid' ? 'bg-good/10 text-good border border-good/20' 
                      : inv.status === 'pending' ? 'bg-warn/10 text-warn border border-warn/20' 
                      : 'bg-muted text-muted-foreground border border-border'
                    }`}>
                      {inv.status}
                    </span>
                    <Link href={`/portal/invoice/${inv.id}`} className="text-text-muted-v4 hover:text-signal transition-colors p-2 bg-ink-surface border border-hairline rounded-lg" title="View Invoice">
                      <FileText className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      </div>
    </motion.div>
  );
}
