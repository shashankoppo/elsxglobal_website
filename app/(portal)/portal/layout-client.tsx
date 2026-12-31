'use client';

import { useState, useEffect, type CSSProperties } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { Logo } from '@/components/site/logo';
import { filterPortalNav, PORTAL_NAV_GROUPS, portalNavExpandedByDefault, portalNavGroupForPath, searchPortalNav } from '@/lib/portal/nav';
import { ACCOUNT_APP_IDS } from '@/lib/portal/entitlements';
import { EntitlementGate } from '@/components/portal/EntitlementGate';
import { DeskLeafNav } from '@/components/portal/DeskLeafNav';
import { PortalAssistant } from '@/components/portal/portal-assistant';
import { EcosystemMonitorBanner } from '@/components/portal/EcosystemMonitorBanner';
import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard, Server, Globe, Receipt, Bell, Menu, X,
  Search, User, LogOut, ChevronDown, Shield, Database, Mail,
  CreditCard, Zap, HardDrive, Bot, Lock, Layers, Handshake, Building2,
  BarChart3, FolderLock, KeyRound,
} from 'lucide-react';

const NAV_ICONS: Record<string, LucideIcon> = {
  '/portal': LayoutDashboard,
  '/portal/console': Layers,
  '/portal/cloud': Layers,
  '/portal/cloud/workers': Zap,
  '/portal/cloud/cdn': Globe,
  '/portal/cloud/waf': Shield,
  '/portal/cloud/onion': Lock,
  '/portal/cloud/storage': HardDrive,
  '/portal/cloud/database': Database,
  '/portal/cloud/dns': Globe,
  '/portal/cloud/ai': Bot,
  '/portal/analytics': BarChart3,
  '/portal/vdr': FolderLock,
  '/portal/licenses': KeyRound,
  '/portal/cloud/tunnels': Lock,
  '/portal/cloud/containers': Server,
  '/portal/cloud/queues': Layers,
  '/portal/cloud/kv': Database,
  '/portal/cloud/pages': Globe,
  '/portal/service': Server,
  '/portal/deploy': Server,
  '/portal/zero-trust': Shield,
  '/portal/app-access': KeyRound,
  '/portal/billing': CreditCard,
  '/portal/retainers': Handshake,
  '/portal/credit-notes': Receipt,
  '/portal/usage': Receipt,
  '/portal/invoice': Receipt,
  '/portal/quotes': Receipt,
  '/portal/support': Mail,
  '/portal/lifecycle': Shield,
  '/vaulthost/kb': Mail,
  '/portal/marketplace': Layers,
  '/portal/downloads': Layers,
  '/reseller': Handshake,
  '/portal/referrals': Handshake,
  '/portal/deal-room': Shield,
  '/portal/partners': Handshake,
  '/portal/partners/ops': Handshake,
  '/portal/partners/infra': Building2,
  '/portal/partners/delivery': Handshake,
  '/portal/partners/settings': Building2,
  '/portal/organization': Building2,
  '/portal/reseller': Handshake,
  '/portal/manage': Layers,
  '/portal/sops': Shield,
  '/portal/company': Handshake,
  '/portal/data-room': Shield,
  '/portal/opensource': Layers,
  '/portal/notifications': Bell,
  '/portal/profile': Shield,
  '/portal/access': Shield,
};

type PortalBrand = {
  source: string;
  display_name: string;
  logo_url: string | null;
  primary_color: string | null;
  support_email: string;
  tagline: string | null;
};

export function PortalLayoutClient({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [user, setUser] = useState<{ email: string } | null>(null);
  const [search, setSearch] = useState('');
  const [brand, setBrand] = useState<PortalBrand | null>(null);
  const [enabledApps, setEnabledApps] = useState<Set<string> | null>(null);
  const [showFullCatalog, setShowFullCatalog] = useState(true);
  const [enterprise, setEnterprise] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [searchHits, setSearchHits] = useState<Array<{ href: string; label: string }>>([]);

  useEffect(() => {
    const loadAccount = async () => {
      const supabase = createClient();
      const notes = fetch('/api/portal/notifications')
        .then((res): Promise<{ data?: { unreadCount?: number }; unreadCount?: number }> => (res.ok ? res.json() : Promise.resolve({})))
        .catch(() => ({ data: undefined, unreadCount: undefined }));
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        setUser({ email: data.user.email || '' });
        const notesJson = await notes;
        const unread = notesJson?.data?.unreadCount ?? notesJson?.unreadCount;
        setUnreadCount(typeof unread === 'number' ? unread : 0);
      }
    };
    void loadAccount().catch(() => undefined);
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadAccount().catch(() => undefined);
    }, 30_000);
    const onFocus = () => { void loadAccount().catch(() => undefined); };
    window.addEventListener('focus', onFocus);
    const init = async () => {
      try {
        const [brandRes, appsRes, prefRes, enterpriseRes] = await Promise.all([
          fetch('/api/portal/brand'),
          fetch('/api/portal/apps/'),
          fetch('/api/portal/sidebar-preferences'),
          fetch('/api/portal/enterprise'),
        ]);
        if (brandRes.ok) {
          const json = await brandRes.json();
          if (json.data?.brand) setBrand(json.data.brand as PortalBrand);
        }
        if (prefRes.ok) {
          const json = await prefRes.json();
          setShowFullCatalog(json.data?.showFullCatalog !== false);
        } else {
          setShowFullCatalog(true);
        }
        if (appsRes.ok) {
          const json = await appsRes.json();
          const ids = new Set<string>([
            ...ACCOUNT_APP_IDS,
            ...(json.data?.apps || []).map((a: { id: string }) => String(a.id)),
          ]);
          setEnabledApps(ids);
        } else {
          setEnabledApps(new Set(ACCOUNT_APP_IDS));
        }
        if (enterpriseRes.ok) {
          const json = await enterpriseRes.json();
          setEnterprise(Boolean(json.data?.enterprise));
        } else {
          setEnterprise(false);
        }
      } catch {
        setEnabledApps(new Set(ACCOUNT_APP_IDS));
        setShowFullCatalog(true);
        setEnterprise(false);
      }
    };
    init();
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const navGroups = PORTAL_NAV_GROUPS.map((group) => ({
    ...group,
    items: filterPortalNav(enabledApps, group.id, { showFullCatalog, enterprise }).map((item) => ({
      ...item,
      icon: NAV_ICONS[item.href] || LayoutDashboard,
    })),
  })).filter((group) => group.items.length > 0);
  const activeGroup = portalNavGroupForPath(pathname || '/portal');

  const brandName = brand?.display_name || 'ELSxGlobal';
  const branded = Boolean(brand?.source && brand.source !== 'platform');
  const brandAccent = brand?.primary_color || undefined;
  const brandStyle: CSSProperties | undefined = brandAccent
    ? ({ ['--brand-accent']: brandAccent } as CSSProperties)
    : undefined;
  const activeCoreStyle: CSSProperties | undefined =
    branded && brandAccent
      ? { backgroundColor: `${brandAccent}18`, borderColor: `${brandAccent}40`, color: brandAccent }
      : undefined;

  function BrandMark({ className }: { className?: string }) {
    if (brand?.logo_url) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={brand.logo_url}
          alt={brandName}
          className={className || 'h-8 w-auto shrink-0'}
          draggable={false}
        />
      );
    }
    return <Logo className={className} />;
  }

  const handleSignOut = async () => {
    await createClient().auth.signOut();
    window.location.href = '/';
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const hits = searchPortalNav(search, enabledApps, { showFullCatalog, enterprise });
    if (hits[0]) {
      router.push(hits[0].href);
      setSearchHits([]);
      return;
    }
    if (search.trim()) router.push(`/portal/console?q=${encodeURIComponent(search.trim())}`);
  };

  const authScreen = /^\/portal\/(login|signup|forgot-password|reset-password)\/?$/.test(pathname || '');
  if (authScreen) {
    return <div className="min-h-[100dvh] bg-background">{children}</div>;
  }
  const consoleScreen = /^\/portal\/service\/[^/]+\/console\/?$/.test(pathname || '');

  return (
    <div className="console-shell min-h-screen" style={brandStyle}>
      {/* Mobile header */}
      <div className="lg:hidden flex items-center justify-between px-4 h-12 border-b border-hairline bg-background sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 -ml-2 rounded-lg hover:bg-muted text-foreground"
            aria-label="Toggle navigation"
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Link href="/portal" className="inline-flex items-center gap-2">
            <BrandMark className="h-7 w-7" />
            <span className="font-semibold text-sm truncate max-w-[9rem]">{brandName}</span>
          </Link>
        </div>
        <button
          type="button"
          onClick={() => setUserMenuOpen(!userMenuOpen)}
          className="p-1.5 rounded hover:bg-muted/60"
          aria-label="Account menu"
        >
          <User className="h-4 w-4" />
        </button>
      </div>

      {/* User dropdown for both mobile & desktop */}
      {userMenuOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
          <div className="fixed right-4 sm:right-6 lg:right-8 top-16 mt-2 w-56 console-panel p-2 z-50 shadow-xl animate-fade-in">
            <div className="px-3 py-2 border-b border-border mb-2">
              <p className="text-sm font-medium truncate">{user?.email || 'User'}</p>
              <p className="text-xs text-muted-foreground truncate">
                {brand?.source && brand.source !== 'platform'
                  ? brand.tagline || `${brandName} portal`
                  : 'Customer Portal'}
              </p>
              {brand?.support_email && brand.source !== 'platform' && (
                <a
                  href={`mailto:${brand.support_email}`}
                  className="text-[10px] text-signal truncate mt-0.5 block hover:underline"
                >
                  {brand.support_email}
                </a>
              )}
            </div>
            <Link href="/portal/profile" onClick={() => setUserMenuOpen(false)} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">
              <User className="h-4 w-4" />Profile
            </Link>
            <Link href="/portal/notifications" onClick={() => setUserMenuOpen(false)} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">
              <Bell className="h-4 w-4" />Notifications
            </Link>
            <Link href="/portal/billing" onClick={() => setUserMenuOpen(false)} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">
              <CreditCard className="h-4 w-4" />Billing
            </Link>
            <div className="border-t border-border mt-2 pt-2">
              <button onClick={handleSignOut} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-red-500 hover:bg-red-500/5 transition-colors">
                <LogOut className="h-4 w-4" />Sign Out
              </button>
            </div>
          </div>
        </>
      )}

      <div className="flex flex-col lg:flex-row min-h-screen">
        {/* Sidebar */}
        <aside className={`console-rail !w-[min(220px,85vw)] lg:!w-[220px] fixed lg:sticky top-12 lg:top-0 left-0 h-[calc(100dvh-3rem)] lg:h-screen max-w-[85vw] z-40 transition-transform flex flex-col ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
          <div className="h-12 px-3 hidden lg:flex items-center border-b border-hairline shrink-0">
            <Link href="/portal" className="inline-flex items-center gap-2 min-w-0">
              <BrandMark className="h-6 w-6" />
              {brand?.logo_url ? (
                <span className="text-[13px] font-semibold truncate text-text-primary-v4">{brandName}</span>
              ) : brand?.source && brand.source !== 'platform' ? (
                <span
                  className="text-[13px] font-semibold truncate"
                  style={brand.primary_color ? { color: brand.primary_color } : undefined}
                >
                  {brandName}
                </span>
              ) : (
                <span className="text-[13px] font-semibold text-text-primary-v4">
                  ELS<span className="text-signal">x</span>Global
                </span>
              )}
            </Link>
          </div>

          <nav className="px-1 py-2 space-y-3 flex-1 overflow-y-auto terminal-scrollbar">
            {navGroups.map((group) => {
              const expanded = openGroups[group.id] ?? portalNavExpandedByDefault(group.id, activeGroup);
              return (
                <div key={group.id} className="space-y-0.5">
                  <button
                    type="button"
                    className="console-section-label w-full text-left flex items-center justify-between"
                    onClick={() => setOpenGroups((prev) => ({ ...prev, [group.id]: !expanded }))}
                  >
                    <span>{group.label}</span>
                    <span className="text-[10px] opacity-60">{expanded ? '–' : '+'}</span>
                  </button>
                  {expanded && group.items.map((item) => {
                    const active =
                      item.href === '/portal'
                        ? pathname === '/portal' || pathname === '/portal/dashboard' || pathname === '/portal/'
                        : item.href === '/portal/cloud'
                          ? pathname === '/portal/cloud' || pathname === '/portal/cloud/'
                          : pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setSidebarOpen(false)}
                        data-active={active}
                        className="console-nav-link"
                        style={active && brandAccent ? activeCoreStyle : undefined}
                      >
                        <item.icon className="h-3.5 w-3.5" />
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          <div className="p-2 border-t border-hairline space-y-0.5 shrink-0">
            <p className="px-2.5 pb-1 text-[10px] text-text-muted-v4 truncate" title={user?.email || undefined}>
              {user?.email || '…'}
            </p>
            <Link href="/portal/notifications" onClick={() => setSidebarOpen(false)} className="console-nav-link">
              <Bell className="h-3.5 w-3.5" />
              Notifications
              {unreadCount > 0 ? <span className="ml-auto text-[10px] text-signal">{unreadCount}</span> : null}
            </Link>
            <label className="console-nav-link cursor-pointer">
              <input
                type="checkbox"
                className="h-3.5 w-3.5"
                checked={showFullCatalog}
                onChange={async (event) => {
                  const next = event.target.checked;
                  setShowFullCatalog(next);
                  await fetch('/api/portal/sidebar-preferences', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ showFullCatalog: next }),
                  }).catch(() => undefined);
                }}
              />
              Full service catalog
            </label>
            <Link href="/portal/profile" onClick={() => setSidebarOpen(false)} className="console-nav-link">
              <User className="h-3.5 w-3.5" />Profile
            </Link>
            <Link href="/vaulthost" className="console-nav-link">
              <Server className="h-3.5 w-3.5" />Browse plans
            </Link>
            <button type="button" onClick={handleSignOut} className="console-nav-link hover:!text-bad">
              <LogOut className="h-3.5 w-3.5" />Sign out
            </button>
          </div>
        </aside>

        {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

        {/* Main content area */}
        <div className="flex-1 min-w-0">
          {/* Topbar — Desktop only */}
          <header className="console-topbar hidden lg:flex">
            <form onSubmit={handleSearch} className="flex-1 max-w-sm relative">
              <div className="relative console-search">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted-v4 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    const value = e.target.value;
                    setSearch(value);
                    setSearchHits(searchPortalNav(value, enabledApps, { showFullCatalog, enterprise }));
                  }}
                  placeholder="Search portal or docs…"
                  className="w-full h-8 pl-8 pr-2 rounded border border-hairline bg-background text-[12.5px] focus:outline-none focus:border-signal/50"
                />
              </div>
              {searchHits.length > 0 && (
                <div className="absolute left-0 right-0 top-9 z-50 rounded border border-hairline bg-background shadow-lg p-1">
                  {searchHits.map((hit) => (
                    <button
                      key={hit.href}
                      type="button"
                      className="w-full text-left px-2 py-1.5 text-[12px] rounded hover:bg-muted/50"
                      onClick={() => {
                        router.push(hit.href);
                        setSearch('');
                        setSearchHits([]);
                      }}
                    >
                      {hit.label}
                    </button>
                  ))}
                </div>
              )}
            </form>

            <div className="flex items-center gap-1.5">
              <Link
                href="/portal/notifications"
                className="p-1.5 rounded hover:bg-muted/60 transition-colors relative"
                aria-label={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-signal" />
                )}
              </Link>
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-1.5 p-1 rounded hover:bg-muted/60 transition-colors"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded border border-hairline bg-muted/40">
                  <User className="h-3 w-3 text-text-secondary-v4" />
                </div>
                <ChevronDown className="h-3 w-3 text-text-muted-v4" />
              </button>
            </div>
          </header>

          <EcosystemMonitorBanner />

          <main className={consoleScreen
            ? 'w-full min-w-0 min-h-[calc(100dvh-3rem)] lg:min-h-[calc(100dvh-2.5rem)]'
            : 'console-page p-4 sm:p-5 lg:p-6 max-w-6xl w-full min-w-0 overflow-x-hidden'}>
            <EntitlementGate pathname={pathname || '/portal'} enabledApps={enabledApps}>
              <DeskLeafNav />
              {children}
            </EntitlementGate>
          </main>
        </div>
      </div>
      <PortalAssistant />
    </div>
  );
}
