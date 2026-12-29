'use client';

import { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { Logo } from '@/components/ui/logo';
import { adminFetch } from './components/admin-fetch';
import { type Stats } from './components/overview-tab';
import {
  LayoutDashboard, Server, Receipt, LifeBuoy, LogOut, Menu, Loader2,
  Users, CreditCard, Package, Wallet, Plus, ShieldCheck, Globe,
  X as XIcon, RefreshCw, Send, Database as DbIcon, Settings,
  ChevronRight, ChevronDown, Search, Tag, Sparkles, ShieldAlert, Zap, HardDrive, Network,
  IndianRupee, BarChart3, Lock, Gauge, KeyRound, FolderLock, Bell
} from 'lucide-react';
import { AdminNotificationBell } from './components/AdminNotificationBell';
import Link from 'next/link';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { CONTACT } from '@/lib/contact';
import { ADMIN_NAV } from '@/lib/admin/nav';
import { canAccessAdminPath, filterAdminNav, staffRoleLabel } from '@/lib/admin/access';
import type { AdminRole } from '@/lib/billing/adminPrivilege';
import { searchAdminNavItems } from '@/lib/console/product-desks';
import { AdminAssistant } from '@/components/admin/admin-assistant';
import { AdminCommandPalette } from '@/components/admin/AdminCommandPalette';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { usePlatformBus } from '@/hooks/use-platform-bus';

export type Tab =
  | 'overview' | 'backend' | 'orders' | 'plans' | 'addons' | 'coupons' | 'services' | 'users' | 'tickets'
  | 'invoices' | 'leads' | 'payments' | 'billing' | 'emails' | 'settings-payment'
  | 'settings-provisioning' | 'settings-site' | 'settings-platform' | 'settings-integrations' | 'settings-nodes'
  | 'cloud' | 'approval-queue' | 'actions' | 'terminal' | 'activity' | 'ai-governance' | 'security'
  | 'workers' | 'storage' | 'dns' | 'tunnels' | 'containers' | 'databases' | 'pages'
  | 'kv' | 'queues' | 'dns-records' | 'subdomains' | 'partners' | 'quotes' | 'marketplace' | 'opensource' | 'deal-rooms' | 'apps' | 'referrals' | 'retainers' | 'iam' | 'lifecycle' | 'connectors' | 'sops' | 'analytics'
  | 'hosting-power' | 'domains' | 'orchestration' | 'usage' | 'cdn' | 'waf' | 'onion'
    | 'staff' | 'macros' | 'credit-notes' | 'brand' | 'sync' | 'licenses' | 'vdr' | 'access' | 'onboarding' | 'notifications'
    | 'models' | 'allocations' | 'automation' | 'ops' | 'settings-access';

interface AdminInfo { email: string; name: string; role: AdminRole; permissions: string[]; }

export const statusColors: Record<string, string> = {
  active: 'text-green-600 bg-green-500/10 border-green-500/20', pending: 'text-amber-600 bg-amber-500/10 border-amber-500/20',
  payment_cancelled: 'text-orange-600 bg-orange-500/10 border-orange-500/20', payment_failed: 'text-red-600 bg-red-500/10 border-red-500/20',
  pending_payment: 'text-amber-600 bg-amber-500/10 border-amber-500/20', pending_verification: 'text-blue-600 bg-blue-500/10 border-blue-500/20',
  provisioning: 'text-blue-600 bg-blue-500/10 border-blue-500/20', paid: 'text-green-600 bg-green-500/10 border-green-500/20',
  open: 'text-blue-600 bg-blue-500/10 border-blue-500/20', resolved: 'text-green-600 bg-green-500/10 border-green-500/20',
  overdue: 'text-red-600 bg-red-500/10 border-red-500/20', sent: 'text-amber-600 bg-amber-500/10 border-amber-500/20',
  draft: 'text-muted-foreground bg-muted/20 border-border', failed: 'text-red-600 bg-red-500/10 border-red-500/20',
  suspended: 'text-red-600 bg-red-500/10 border-red-500/20', cancelled: 'text-muted-foreground bg-muted/20 border-border',
  closed: 'text-muted-foreground bg-muted/20 border-border', refunded: 'text-purple-600 bg-purple-500/10 border-purple-500/20',
  completed: 'text-green-600 bg-green-500/10 border-green-500/20', initiated: 'text-blue-600 bg-blue-500/10 border-blue-500/20',
  new: 'text-blue-600 bg-blue-500/10 border-blue-500/20', contacted: 'text-amber-600 bg-amber-500/10 border-amber-500/20',
  qualified: 'text-green-600 bg-green-500/10 border-green-500/20',
};

const NAV_ICONS: Record<string, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  apps: Package,
  sync: RefreshCw,
  referrals: Tag,
  backend: LayoutDashboard,
  orders: CreditCard,
  services: Server,
  'hosting-power': Zap,
  domains: Globe,
  'approval-queue': ShieldCheck,
  actions: ShieldCheck,
  orchestration: Server,
  connectors: Network,
  sops: ShieldCheck,
  terminal: ShieldCheck,
  workers: Zap,
  pages: Globe,
  containers: Server,
  tunnels: ShieldAlert,
  cdn: Globe,
  waf: ShieldAlert,
  onion: Lock,
  storage: HardDrive,
  databases: DbIcon,
  kv: DbIcon,
  queues: Send,
  dns: Network,
  'dns-records': Network,
  subdomains: Globe,
  'ai-governance': Sparkles,
  analytics: BarChart3,
  licenses: KeyRound,
  vdr: FolderLock,
  security: ShieldAlert,
  cloud: Globe,
  plans: Package,
  addons: Plus,
  coupons: Tag,
  users: Users,
  onboarding: Users,
  staff: Users,
  access: ShieldCheck,
  lifecycle: LifeBuoy,
  iam: ShieldCheck,
  tickets: LifeBuoy,
  macros: LifeBuoy,
  invoices: Receipt,
  'credit-notes': Receipt,
  billing: IndianRupee,
  usage: Gauge,
  partners: Users,
  brand: Sparkles,
  quotes: Receipt,
  marketplace: Package,
  opensource: Package,
  'deal-rooms': LifeBuoy,
  retainers: LifeBuoy,
  payments: Wallet,
  leads: DbIcon,
  activity: ShieldCheck,
  notifications: Bell,
  emails: Send,
  'settings-payment': CreditCard,
  'settings-provisioning': Server,
  'settings-integrations': DbIcon,
  'settings-nodes': Server,
  'settings-site': Settings,
  'settings-platform': Settings,
  'settings-access': Gauge,
  models: DbIcon,
  allocations: Gauge,
  automation: Zap,
  ops: ShieldCheck,
};

/** Built from lib/admin/nav.ts — do not hand-edit item lists here. */
export const navSections: {
  label: string;
  items: { id: Tab; link: string; label: string; manages: string; icon: typeof LayoutDashboard; badge?: number }[];
}[] = ADMIN_NAV.map((section) => ({
  label: section.title,
  items: section.items.map((item) => ({
    id: item.id as Tab,
    link: item.href,
    label: item.label,
    manages: item.manages,
    icon: NAV_ICONS[item.id] || LayoutDashboard,
    badge: item.badgeable ? 0 : undefined,
  })),
}));

async function adminRead(action: string, payload?: Record<string, unknown>): Promise<Response> {
  try {
    return await adminFetch(action, payload);
  } catch {
    return new Response(JSON.stringify({ error: 'Connection lost. Retry shortly.' }), { status: 503 });
  }
}

export const AdminContext = createContext<any>(null);
export const useAdmin = () => useContext(AdminContext);

export function AdminLayoutClient({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [admin, setAdmin] = useState<AdminInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [statsError, setStatsError] = useState('');
  const shellLoadedAt = useRef(0);
  const [orders, setOrders] = useState<Record<string, unknown>[]>([]);
  const [plans, setPlans] = useState<Record<string, unknown>[]>([]);
  const [addons, setAddons] = useState<Record<string, unknown>[]>([]);
  const [tickets, setTickets] = useState<Record<string, unknown>[]>([]);
  const [invoices, setInvoices] = useState<Record<string, unknown>[]>([]);
  const [users, setUsers] = useState<Record<string, unknown>[]>([]);
  const [leads, setLeads] = useState<Record<string, unknown>[]>([]);
  const [ordersError, setOrdersError] = useState('');
  const [leadsError, setLeadsError] = useState('');
  const [addonsError, setAddonsError] = useState('');
  const [usersError, setUsersError] = useState('');
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchResults, setSearchResults] = useState<{
    orders: Array<{ id: string; plan_name?: string; domain?: string; status?: string }>;
    tickets: Array<{ id: string; subject?: string; status?: string }>;
    users: Array<{ id: string; email?: string }>;
    invoices: Array<{ id: string; invoice_number?: string; status?: string }>;
    services: Array<{ id: string; plan_name?: string; hostname?: string; status?: string }>;
    leads: Array<{ id: string; full_name?: string; work_email?: string; status?: string }>;
  } | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuFilter, setMenuFilter] = useState('');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(searchQuery, 280);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    setSearchQuery(String(params.get('q') || ''));
    setStatusFilter(String(params.get('status') || 'all') || 'all');
  }, [pathname]);
  const staffRole: AdminRole = admin?.role || 'none';
  const roleNav = useMemo(() => {
    const filtered = filterAdminNav(staffRole);
    return filtered.map((section) => ({
      label: section.title,
      items: section.items.map((item) => ({
        id: item.id as Tab,
        link: item.href,
        label: item.label,
        manages: item.manages,
        icon: NAV_ICONS[item.id] || LayoutDashboard,
        badge: item.badgeable ? 0 : undefined,
      })),
    }));
  }, [staffRole]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const q = globalSearch.trim();
    if (q.length < 2) {
      setSearchResults(null);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await adminFetch('global-search', { query: q });
        if (res.ok) {
          const data = await res.json();
          setSearchResults({
            orders: data.orders || [],
            tickets: data.tickets || [],
            users: data.users || [],
            invoices: data.invoices || [],
            services: data.services || [],
            leads: data.leads || [],
          });
          setSearchOpen(true);
        }
      } finally {
        setSearchLoading(false);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [globalSearch]);

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchStats = useCallback(async () => {
    const res = await adminRead('stats');
    const d = await res.json().catch(() => null);
    if (res.ok && d) {
      setStats(d);
      setStatsError('');
      return;
    }
    setStatsError('Could not load overview stats');
    showToast('error', 'Could not load overview stats');
  }, []);

  const fetchOrders = useCallback(async () => {
    const res = await adminRead('get-orders', { q: debouncedSearch, status: statusFilter });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setOrders((d as { data?: Record<string, unknown>[] }).data || []);
      setOrdersError('');
      return;
    }
    setOrdersError((d as { error?: string }).error || 'Could not load orders');
    showToast('error', (d as { error?: string }).error || 'Could not load orders');
  }, [debouncedSearch, statusFilter]);

  const fetchPlans = useCallback(async () => {
    const res = await adminRead('list-plans', {});
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setPlans((d as { data?: Record<string, unknown>[] }).data || []);
      return;
    }
    showToast('error', (d as { error?: string }).error || 'Could not load plans');
  }, []);

  const fetchAddons = useCallback(async () => {
    const res = await adminRead('list-addons', {});
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setAddons((d as { data?: Record<string, unknown>[] }).data || []);
      setAddonsError('');
      return;
    }
    setAddonsError((d as { error?: string }).error || 'Could not load add-ons');
    showToast('error', (d as { error?: string }).error || 'Could not load add-ons');
  }, []);

  const fetchTickets = useCallback(async () => {
    const res = await adminRead('get-tickets', { q: debouncedSearch, status: statusFilter });
    const d = await res.json().catch(() => ({}));
    if (res.ok) { setTickets((d as { data?: Record<string, unknown>[] }).data || []); return; }
    showToast('error', (d as { error?: string }).error || 'Could not load tickets');
  }, [debouncedSearch, statusFilter]);

  const fetchInvoices = useCallback(async () => {
    const res = await adminRead('get-invoices', { q: debouncedSearch, status: statusFilter });
    const d = await res.json().catch(() => ({}));
    if (res.ok) { setInvoices((d as { data?: Record<string, unknown>[] }).data || []); return; }
    showToast('error', (d as { error?: string }).error || 'Could not load invoices');
  }, [debouncedSearch, statusFilter]);

  const fetchLeads = useCallback(async () => {
    const res = await adminRead('get-leads');
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setLeads((d as { data?: Record<string, unknown>[] }).data || []);
      setLeadsError('');
      return;
    }
    setLeadsError((d as { error?: string }).error || 'Could not load leads');
    showToast('error', (d as { error?: string }).error || 'Could not load leads');
  }, []);

  const fetchUsers = useCallback(async () => {
    const res = await adminRead('list-users', { q: debouncedSearch, status: statusFilter });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setUsers(((data as { users?: Record<string, unknown>[] }).users) || []);
      setUsersError('');
      return;
    }
    setUsersError((data as { error?: string }).error || 'Could not load users');
    showToast('error', (data as { error?: string }).error || 'Could not load users');
  }, [debouncedSearch, statusFilter]);

  const fetchPendingApprovals = useCallback(async () => {
    try {
      const res = await fetch('/api/action-gateway/approvals', { credentials: 'include' });
      if (!res.ok) {
        showToast('error', 'Approval badge could not be loaded');
        return;
      }
      const data = await res.json();
      const rows = Array.isArray(data.approvals) ? data.approvals : [];
      setPendingApprovals(rows.filter((r: { status?: string }) => r.status === 'pending_staff_approval' || r.status === 'pending').length);
    } catch {
      showToast('error', 'Approval badge could not be loaded');
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    shellLoadedAt.current = Date.now();
    const desk = pathname.replace(/\/+$/, '').split('/').pop() || 'overview';
    const home = desk === 'overview' || desk === 'admin';
    const jobs: Promise<void>[] = [fetchStats(), fetchPendingApprovals()];
    if (home || desk === 'orders') jobs.push(fetchOrders());
    if (home || desk === 'tickets') jobs.push(fetchTickets());
    if (desk === 'invoices') jobs.push(fetchInvoices());
    if (desk === 'users') jobs.push(fetchUsers());
    if (desk === 'leads') jobs.push(fetchLeads());
    if (desk === 'plans' || desk === 'hosting-plans') jobs.push(fetchPlans());
    if (desk === 'addons') jobs.push(fetchAddons());
    await Promise.all(jobs);
    setRefreshing(false);
  }, [pathname, fetchStats, fetchOrders, fetchPlans, fetchAddons, fetchTickets, fetchInvoices, fetchUsers, fetchLeads, fetchPendingApprovals]);

  useEffect(() => {
    // Skip auth check on login/reset/setup pages
    if (pathname.includes('/login') || pathname.includes('/reset') || pathname.includes('/setup')) {
      setLoading(false);
      return;
    }
    
    let isMounted = true;
    const checkUser = async () => {
      try {
        const sessionRes = await adminRead('staff-session');
        const session = sessionRes.ok ? await sessionRes.json().catch(() => ({})) : {};
        const role = (session.role as AdminRole) || 'none';
        if (isMounted) {
          setAdmin({
            email: session.email || CONTACT.email.general,
            name: sessionRes.ok ? staffRoleLabel(role) : 'Administrator',
            role,
            permissions: Array.isArray(session.permissions) ? session.permissions : [],
          });
          setLoading(false);
        }
      } catch {
        if (isMounted) {
          setAdmin({ email: CONTACT.email.general, name: 'Administrator', role: 'none', permissions: [] });
          setLoading(false);
        }
      }
    };
    checkUser();
    return () => { isMounted = false; };
  }, []);

  const deskId = (pathname.replace(/\/+$/, '').split('/').pop() || 'overview');

  useEffect(() => {
    if (pathname.includes('/login') || pathname.includes('/reset') || pathname.includes('/setup')) return;
    if (Date.now() - shellLoadedAt.current < 30_000) return;
    shellLoadedAt.current = Date.now();
    void fetchStats();
    void fetchPendingApprovals();
  }, [pathname, fetchStats, fetchPendingApprovals]);

  useEffect(() => {
    if (pathname.includes('/login') || pathname.includes('/reset') || pathname.includes('/setup')) return;
    if (deskId === 'overview' || deskId === 'admin' || deskId === 'orders') void fetchOrders();
    if (deskId === 'overview' || deskId === 'admin' || deskId === 'tickets') void fetchTickets();
    if (deskId === 'invoices') void fetchInvoices();
    if (deskId === 'users') void fetchUsers();
    if (deskId === 'leads') void fetchLeads();
    if (deskId === 'plans' || deskId === 'hosting-plans') void fetchPlans();
    if (deskId === 'addons') void fetchAddons();
  }, [debouncedSearch, statusFilter, deskId, pathname, fetchOrders, fetchTickets, fetchInvoices, fetchUsers, fetchLeads, fetchPlans, fetchAddons]);

  usePlatformBus((events) => {
    const home = deskId === 'overview' || deskId === 'admin';
    if (events.some((event) => event.channel === 'sale.quote' || event.channel === 'billing.order' || event.event_type.includes('order'))) {
      if (home || deskId === 'orders') void fetchOrders();
      void fetchStats();
    }
    if (events.some((event) => event.channel === 'ops.ticket' || event.channel === 'helpdesk.ticket')) {
      if (home || deskId === 'tickets') void fetchTickets();
    }
    if (deskId === 'users' && events.some((event) => event.channel === 'res.users' || event.event_type.startsWith('user.'))) {
      void fetchUsers();
    }
  }, !pathname.includes('/login') && !pathname.includes('/reset') && !pathname.includes('/setup'));

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = '/admin/login/';
  };

  const updateOrderStatus = async (orderId: string, status: string, manualOnly?: boolean) => {
    setActionLoading(orderId);
    const res = await adminFetch('approve-order', { orderId, newStatus: status, manualOnly: Boolean(manualOnly) });
    if (res.ok) {
      showToast(
        'success',
        status === 'active'
          ? manualOnly
            ? 'Order approved — queued for manual server setup'
            : 'Order approved — automated provisioning triggered'
          : `Order marked as ${status}`
      );
      fetchOrders();
      fetchStats();
      setActionLoading(null);
      return true;
    }
    const d = await res.json().catch(() => ({}));
    showToast('error', d.error || 'Failed');
    setActionLoading(null);
    return false;
  };

  const refundOrder = async (orderId: string, reason: string, markOnly?: boolean): Promise<boolean> => {
    setActionLoading(orderId);
    try {
      const res = await adminFetch('refund-order', {
        orderId,
        refundReason: reason,
        markOnly: Boolean(markOnly),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        const note = (d as { creditNoteId?: string }).creditNoteId;
        const warn = (d as { bookkeepingWarning?: string | null }).bookkeepingWarning;
        showToast(
          'success',
          note
            ? `Exceptional refund recorded · credit note ${String(note).slice(0, 8)}…`
            : 'Exceptional refund recorded — services suspended (not a customer entitlement)'
        );
        if (warn) showToast('error', warn);
        fetchOrders();
        fetchStats();
        return true;
      }
      showToast('error', (d as { error?: string }).error || 'Exceptional refund failed');
      return false;
    } catch {
      showToast('error', 'Exceptional refund failed — network error');
      return false;
    } finally {
      setActionLoading(null);
    }
  };

  const togglePlanActive = async (planId: string, current: boolean) => {
    setActionLoading(planId);
    const plan = plans.find((p) => String(p.id) === planId);
    const res = await adminFetch('save-plan', {
      ...(plan || { id: planId, name: planId, tier: 'shared', price_monthly: 0 }),
      id: planId,
      is_active: !current,
      price_monthly: Number(plan?.price_monthly) || 0,
      price_annual: Number(plan?.price_annual) || 0,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) showToast('error', (body as { error?: string }).error || 'Could not update plan'); else { showToast('success', `Plan ${!current ? 'activated' : 'deactivated'}`); fetchPlans(); fetchStats(); }
    setActionLoading(null);
  };

  const deletePlan = async (planId: string) => {
    if (!confirm('Delete this plan? This cannot be undone.')) return;
    setActionLoading(planId);
    const res = await adminFetch('delete-plan', { planId });
    const body = await res.json().catch(() => ({}));
    if (res.ok) { showToast('success', 'Plan deleted'); fetchPlans(); fetchStats(); }
    else showToast('error', (body as { error?: string }).error || 'Delete failed');
    setActionLoading(null);
  };

  const toggleAddonActive = async (addonId: string, current: boolean) => {
    setActionLoading(addonId);
    const addon = addons.find((a) => String(a.id) === addonId);
    const res = await adminFetch('save-addon', {
      ...(addon || { id: addonId, name: addonId, category: 'general', price_monthly: 0 }),
      id: addonId,
      is_active: !current,
    });
    if (!res.ok) showToast('error', 'Failed'); else { showToast('success', `Add-on ${!current ? 'activated' : 'deactivated'}`); fetchAddons(); fetchStats(); }
    setActionLoading(null);
  };

  const deleteAddon = async (addonId: string) => {
    if (!confirm('Delete this add-on?')) return;
    setActionLoading(addonId);
    const res = await adminFetch('delete-addon', { addonId });
    if (res.ok) { showToast('success', 'Add-on deleted'); fetchAddons(); fetchStats(); }
    else showToast('error', 'Delete failed');
    setActionLoading(null);
  };

  const updateTicketStatus = async (ticketId: string, status: string, extra?: Record<string, string>) => {
    setActionLoading(ticketId);
    const res = await adminFetch('update-ticket', { ticketId, status, ...(extra || {}) });
    if (!res.ok) showToast('error', 'Failed to update ticket');
    else { showToast('success', `Ticket ${status}`); fetchTickets(); fetchStats(); }
    setActionLoading(null);
  };


  const badgeMap: Partial<Record<Tab, number>> = {
    orders: stats?.pendingOrders || 0,
    services: stats?.activeServices || 0,
    tickets: stats?.openTickets || 0,
    invoices: stats?.unpaidInvoices || 0,
    'approval-queue': pendingApprovals,
    users: stats?.totalUsers || users.length,
  };
  roleNav.forEach((s) => s.items.forEach((item) => {
    if (badgeMap[item.id] !== undefined) item.badge = badgeMap[item.id];
  }));

  const filteredOrders = orders.filter((o) => {
    const needle = searchQuery.toLowerCase();
    const matchesSearch = !searchQuery
      || String(o.plan_name || '').toLowerCase().includes(needle)
      || String(o.id || '').toLowerCase().includes(needle)
      || String(o.domain || '').toLowerCase().includes(needle)
      || String(o.user_email || o.customer_email || '').toLowerCase().includes(needle)
      || String(o.user_id || '').toLowerCase().includes(needle);
    const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const cleanPath = pathname.replace(/\/+$/, '');
  const lastSegment = cleanPath.split('/').pop() || 'overview';
  const activeTabId = (lastSegment && lastSegment !== 'admin') ? (lastSegment as Tab) : 'overview';
  const activeLabel = roleNav.flatMap((s) => s.items).find((i) => i.id === activeTabId)?.label
    || navSections.flatMap((s) => s.items).find((i) => i.id === activeTabId)?.label
    || 'Overview';
  const visibleNav = searchAdminNavItems(menuFilter, roleNav);
  const deskAllowed = canAccessAdminPath(staffRole, pathname);

  const contextValue = {
    admin, loading, stats, statsError, orders, plans, addons, tickets, invoices, users, leads,
    ordersError, leadsError, addonsError, usersError,
    searchQuery, setSearchQuery, statusFilter, setStatusFilter, actionLoading, toast,
    refreshing, globalSearch, setGlobalSearch, showToast, fetchStats, fetchOrders,
    fetchPlans, fetchAddons, fetchTickets, fetchInvoices, fetchLeads, fetchUsers,
    refreshAll, updateOrderStatus, refundOrder, togglePlanActive, deletePlan,
    toggleAddonActive, deleteAddon, updateTicketStatus, filteredOrders, statusColors,
  };

  // Auth pages: render ONLY the children, no sidebar/topbar at all
  const isAuthPage = pathname.includes('/login') || pathname.includes('/reset') || pathname.includes('/setup');
  if (isAuthPage) {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="console-shell min-h-screen flex items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <AdminContext.Provider value={contextValue}>
      <div className="console-shell min-h-screen">
        {/* Toast */}
        {toast && (
          <div className={`fixed top-6 right-6 z-[100] px-5 py-3.5 rounded-panel border text-sm font-medium shadow-xl animate-fade-up flex items-center gap-2.5 ${toast.type === 'success' ? 'bg-good/10 border-good/30 text-good' : 'bg-bad/10 border-bad/30 text-bad'}`}>
            {toast.type === 'success' ? <ShieldCheck className="h-4 w-4" /> : <XIcon className="h-4 w-4" />}
            {toast.msg}
          </div>
        )}

        {/* Mobile header */}
        <div className="lg:hidden flex items-center justify-between px-4 h-12 border-b border-hairline bg-background sticky top-0 z-50">
          <Logo />
          <div className="flex items-center gap-1">
            <AdminNotificationBell onCritical={(title) => showToast('error', title)} />
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 -mr-2 rounded hover:bg-muted/50 transition-colors">
              {sidebarOpen ? <XIcon className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <div className="flex min-h-[calc(100dvh-3rem)] lg:h-screen">
          {sidebarOpen && (
            <div className="fixed inset-0 bg-black/40 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
          )}

          <aside className={`admin-sidebar console-rail !w-[min(248px,88vw)] lg:!w-[248px] fixed top-12 bottom-0 left-0 z-40 flex flex-col transition-transform duration-200 ease-out lg:static lg:inset-y-0 lg:z-auto lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
            <div className="h-12 flex items-center px-3 shrink-0 border-b border-hairline">
              <Link href="/admin/overview/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
                <div className="h-5 w-5 rounded border border-signal/40 bg-signal/15 flex items-center justify-center">
                  <ShieldCheck className="h-3 w-3 text-signal" />
                </div>
                <span className="flex flex-col leading-tight">
                  <span className="font-semibold text-[13px] tracking-tight text-text-primary-v4">ELSxGlobal</span>
                  <span className="text-[10px] uppercase tracking-[0.14em] text-text-muted-v4">Management console</span>
                </span>
              </Link>
            </div>

            <div className="console-toolbar px-2 pt-2 shrink-0 space-y-2">
              <label className="console-search">
                <Search aria-hidden />
                <input
                  value={menuFilter}
                  onChange={(e) => setMenuFilter(e.target.value)}
                  placeholder="Filter menu"
                  aria-label="Filter admin menu"
                />
              </label>
              <div className="flex flex-wrap gap-1 px-1">
                {canAccessAdminPath(staffRole, '/admin/orders/') ? (
                  <Link href="/admin/orders/" onClick={() => setSidebarOpen(false)} className="rounded border border-hairline px-1.5 py-0.5 text-[10px] text-text-muted-v4 hover:text-text-primary-v4">Orders</Link>
                ) : null}
                {canAccessAdminPath(staffRole, '/admin/tickets/') ? (
                  <Link href="/admin/tickets/" onClick={() => setSidebarOpen(false)} className="rounded border border-hairline px-1.5 py-0.5 text-[10px] text-text-muted-v4 hover:text-text-primary-v4">Tickets</Link>
                ) : null}
                {canAccessAdminPath(staffRole, '/admin/approval-queue/') ? (
                  <Link href="/admin/approval-queue/" onClick={() => setSidebarOpen(false)} className="rounded border border-hairline px-1.5 py-0.5 text-[10px] text-text-muted-v4 hover:text-text-primary-v4">Approvals</Link>
                ) : null}
                {canAccessAdminPath(staffRole, '/admin/onboarding/') ? (
                  <Link href="/admin/onboarding/" onClick={() => setSidebarOpen(false)} className="rounded border border-hairline px-1.5 py-0.5 text-[10px] text-text-muted-v4 hover:text-text-primary-v4">Onboard</Link>
                ) : null}
              </div>
            </div>

            <nav className="px-1 py-2 flex-1 overflow-y-auto admin-scroll">
              {visibleNav.map((section) => {
                const collapsed = !menuFilter && Boolean(collapsedSections[section.label]);
                return (
                <div key={section.label} className="mb-3">
                  <button
                    type="button"
                    className="console-section-label flex w-full items-center justify-between"
                    onClick={() => setCollapsedSections((prev) => ({ ...prev, [section.label]: !prev[section.label] }))}
                  >
                    <span>{section.label}</span>
                    <span className="flex items-center gap-1.5">
                      <span className="text-[10px] tabular-nums opacity-60">{section.items.length}</span>
                      <ChevronDown className={`h-3 w-3 opacity-60 transition-transform ${collapsed ? '-rotate-90' : ''}`} />
                    </span>
                  </button>
                  {collapsed ? null : (
                  <div>
                    {section.items.map((item) => (
                      <Link
                        key={item.id}
                        href={item.link}
                        prefetch={false}
                        onClick={() => { setSidebarOpen(false); setSearchQuery(''); setStatusFilter('all'); }}
                        data-active={activeTabId === item.id}
                        className={`console-nav-link admin-nav-item ${activeTabId === item.id ? 'active' : ''}`}
                      >
                        <item.icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="flex-1 text-left truncate">{item.label}</span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span className="console-chip" data-tone="signal">{item.badge}</span>
                        )}
                      </Link>
                    ))}
                  </div>
                  )}
                </div>
                );
              })}
              {visibleNav.length === 0 ? (
                <p className="px-2 py-3 text-[11px] text-text-muted-v4">No menu items match this filter.</p>
              ) : null}
            </nav>

            {/* Footer */}
            <div className="p-3 border-t border-hairline space-y-1 shrink-0">
              <div className="flex items-center gap-2 px-2 py-2 mb-2">
                <div className="w-6 h-6 rounded-panel bg-signal/20 flex items-center justify-center text-signal font-semibold text-xs shrink-0">
                  {admin?.name?.charAt(0).toUpperCase() || 'A'}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-text-primary-v4 truncate">{admin?.name}</p>
                  <p className="text-[10px] text-text-muted-v4 truncate">{admin?.email}</p>
                </div>
              </div>
              <Link href="/admin/access/" className="console-nav-link">
                <ShieldCheck className="h-3.5 w-3.5" />My access
              </Link>
              <Link href="/" className="console-nav-link">
                <Globe className="h-3.5 w-3.5" />View Site
              </Link>
              <button onClick={handleSignOut} className="console-nav-link hover:!text-bad hover:!bg-bad/10">
                <LogOut className="h-3.5 w-3.5" />Sign Out
              </button>
            </div>
          </aside>

          <div className="flex-1 flex flex-col min-w-0 bg-background">
            <div className="console-topbar hidden lg:flex">
              <div className="flex items-center gap-1.5 text-[12.5px]">
                <span className="text-text-muted-v4">ELSxGlobal</span>
                <ChevronRight className="h-3 w-3 text-text-muted-v4 opacity-50" />
                <span className="text-text-muted-v4">Management console</span>
                <ChevronRight className="h-3 w-3 text-text-muted-v4 opacity-50" />
                <span className="text-text-primary-v4 font-medium">{activeLabel}</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={globalSearch}
                    onFocus={() => setSearchOpen(true)}
                    onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                    onChange={(e) => { setGlobalSearch(e.target.value); setSearchOpen(true); }}
                    placeholder="Search resources (Ctrl+K)"
                    className="w-48 xl:w-64 pl-8 pr-7 py-1.5 rounded-md bg-muted/50 border border-border text-[13px] focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary focus:w-56 xl:focus:w-72 transition-all"
                  />
                  {searchLoading && (
                    <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-muted-foreground" />
                  )}
                  {searchOpen && globalSearch.trim().length >= 2 && searchResults && (
                    <div className="absolute right-0 mt-1.5 w-80 max-h-96 overflow-y-auto rounded-lg bg-background border border-border shadow-xl z-50 p-2 space-y-2 text-[12px]">
                      {searchResults.orders.length === 0 && searchResults.tickets.length === 0 && searchResults.users.length === 0 && searchResults.invoices.length === 0 && searchResults.services.length === 0 && searchResults.leads.length === 0 ? (
                        <div className="py-4 text-center text-muted-foreground">No matching resources for &ldquo;{globalSearch}&rdquo;</div>
                      ) : (
                        <>
                          {searchResults.orders.length > 0 && (
                            <div>
                              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Orders</div>
                              {searchResults.orders.map((o) => (
                                <Link
                                  key={o.id}
                                  href={`/admin/orders/?q=${encodeURIComponent(o.id)}`}
                                  onClick={() => { setSearchOpen(false); setSearchQuery(o.id); }}
                                  className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-muted/60 transition-colors"
                                >
                                  <span className="truncate font-medium text-foreground">{o.plan_name || 'Order'} {o.domain ? `(${o.domain})` : ''}</span>
                                  <span className="ml-2 text-[10px] uppercase text-muted-foreground">{o.status}</span>
                                </Link>
                              ))}
                            </div>
                          )}
                          {searchResults.users.length > 0 && (
                            <div>
                              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Users</div>
                              {searchResults.users.map((u) => (
                                <Link
                                  key={u.id}
                                  href={`/admin/users/?user=${encodeURIComponent(u.id)}&q=${encodeURIComponent(u.email || u.id)}`}
                                  onClick={() => setSearchOpen(false)}
                                  className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-muted/60 transition-colors"
                                >
                                  <span className="truncate font-medium text-foreground">{u.email || u.id}</span>
                                  <span className="ml-2 text-[10px] text-muted-foreground">Customer</span>
                                </Link>
                              ))}
                            </div>
                          )}
                          {searchResults.tickets.length > 0 && (
                            <div>
                              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tickets</div>
                              {searchResults.tickets.map((t) => (
                                <Link
                                  key={t.id}
                                  href={`/admin/tickets/?q=${encodeURIComponent(t.subject || t.id)}`}
                                  onClick={() => { setSearchOpen(false); setSearchQuery(t.subject || t.id); }}
                                  className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-muted/60 transition-colors"
                                >
                                  <span className="truncate font-medium text-foreground">{t.subject || 'Support Ticket'}</span>
                                  <span className="ml-2 text-[10px] uppercase text-muted-foreground">{t.status}</span>
                                </Link>
                              ))}
                            </div>
                          )}
                          {searchResults.invoices.length > 0 && (
                            <div>
                              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Invoices</div>
                              {searchResults.invoices.map((inv) => (
                                <Link
                                  key={inv.id}
                                  href={`/admin/invoices/?q=${encodeURIComponent(inv.invoice_number || inv.id)}`}
                                  onClick={() => setSearchOpen(false)}
                                  className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-muted/60 transition-colors"
                                >
                                  <span className="truncate font-medium text-foreground">{inv.invoice_number || inv.id}</span>
                                  <span className="ml-2 text-[10px] uppercase text-muted-foreground">{inv.status}</span>
                                </Link>
                              ))}
                            </div>
                          )}
                          {searchResults.services.length > 0 && (
                            <div>
                              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Services</div>
                              {searchResults.services.map((svc) => (
                                <Link
                                  key={svc.id}
                                  href={`/admin/services/?q=${encodeURIComponent(svc.hostname || svc.plan_name || svc.id)}`}
                                  onClick={() => setSearchOpen(false)}
                                  className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-muted/60 transition-colors"
                                >
                                  <span className="truncate font-medium text-foreground">{svc.plan_name || 'Service'} {svc.hostname ? `(${svc.hostname})` : ''}</span>
                                  <span className="ml-2 text-[10px] uppercase text-muted-foreground">{svc.status}</span>
                                </Link>
                              ))}
                            </div>
                          )}
                          {searchResults.leads.length > 0 && (
                            <div>
                              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Leads</div>
                              {searchResults.leads.map((lead) => (
                                <Link
                                  key={lead.id}
                                  href={`/admin/leads/?q=${encodeURIComponent(lead.work_email || lead.full_name || lead.id)}`}
                                  onClick={() => setSearchOpen(false)}
                                  className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-muted/60 transition-colors"
                                >
                                  <span className="truncate font-medium text-foreground">{lead.full_name || lead.work_email || 'Lead'}</span>
                                  <span className="ml-2 text-[10px] uppercase text-muted-foreground">{lead.status}</span>
                                </Link>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
                <div className="h-4 w-px bg-border mx-1" />
                <span className="hidden xl:inline-flex items-center rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                  {staffRoleLabel(staffRole)}
                </span>
                <AdminNotificationBell onCritical={(title) => showToast('error', title)} />
                <button onClick={refreshAll} disabled={refreshing} className="p-1.5 rounded-md text-muted-foreground hover:bg-muted transition-colors disabled:opacity-50" title="Refresh data">
                  <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
                <ThemeToggle />
              </div>
            </div>

            {/* Page content */}
            <main className="flex-1 p-4 sm:p-5 w-full min-w-0 overflow-auto">
              <div key={activeTabId} className="admin-page-enter console-page w-full max-w-[1600px]">
                {deskAllowed ? (
                  children
                ) : (
                  <div className="rounded-lg border border-border p-6 space-y-2">
                    <h1 className="text-lg font-semibold">This desk is outside your role</h1>
                    <p className="text-sm text-muted-foreground">
                      {staffRoleLabel(staffRole)} cannot open this area. The API will also reject writes. Ask a master admin if you need a different staff role.
                    </p>
                    <Link href="/admin/access/" className="text-sm underline">
                      Open access matrix
                    </Link>
                  </div>
                )}
              </div>
            </main>
          </div>
        </div>
      </div>
      <AdminCommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <AdminAssistant />
    </AdminContext.Provider>
  );
}
