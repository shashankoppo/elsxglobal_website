'use client';

import { useState, useEffect, useCallback, type CSSProperties } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { Logo } from '@/components/site/logo';
import {
  filterPortalNav,
  PORTAL_NAV_GROUPS,
  portalNavGroupForPath,
  portalNavLabelForPath,
  portalNavSectionForGroup,
  type PortalNavSectionId,
} from '@/lib/portal/nav';
import {
  readPortalPins,
  readPortalRailCollapsed,
  readPortalVisits,
  recordPortalVisit,
  togglePortalPin,
  writePortalRailCollapsed,
  type PortalVisit,
} from '@/lib/portal/nav-memory';
import { ACCOUNT_APP_IDS } from '@/lib/portal/entitlements';
import { EntitlementGate } from '@/components/portal/EntitlementGate';
import { DeskLeafNav } from '@/components/portal/DeskLeafNav';
import { DeskOrientation } from '@/components/portal/DeskOrientation';
import { PortalAssistant } from '@/components/portal/portal-assistant';
import { EcosystemMonitorBanner } from '@/components/portal/EcosystemMonitorBanner';
import { PortalCommandPalette } from '@/components/portal/PortalCommandPalette';
import { PortalNavRail, PortalRailFooter } from '@/components/portal/PortalNavRail';
import { Bell, Menu, Search, User, X, ChevronDown, CreditCard, LogOut } from 'lucide-react';

type PortalBrand = {
  source: string;
  display_name: string;
  logo_url: string | null;
  primary_color: string | null;
  support_email: string;
  tagline: string | null;
};

export function PortalLayoutClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [user, setUser] = useState<{ email: string } | null>(null);
  const [brand, setBrand] = useState<PortalBrand | null>(null);
  const [enabledApps, setEnabledApps] = useState<Set<string> | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [showFullCatalog, setShowFullCatalog] = useState(true);
  const [enterprise, setEnterprise] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [openSections, setOpenSections] = useState<Partial<Record<PortalNavSectionId, boolean>>>({});
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pins, setPins] = useState<string[]>([]);
  const [visits, setVisits] = useState<PortalVisit[]>([]);
  const [railCollapsed, setRailCollapsed] = useState(false);

  const loadCatalog = useCallback(async () => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 45000);
    setCatalogError(null);
    const signal = controller.signal;

    const loadApps = async () => {
      try {
        const appsRes = await fetch('/api/portal/apps/', { signal });
        if (appsRes.ok) {
          const json = await appsRes.json();
          const ids = new Set<string>([
            ...ACCOUNT_APP_IDS,
            ...(json.data?.apps || []).map((a: { id: string }) => String(a.id)),
          ]);
          setEnabledApps(ids);
          setCatalogError(null);
          return;
        }
        setCatalogError('Account products could not be loaded. Retry to open paid desks.');
      } catch {
        setCatalogError('Account products could not be loaded. Check the connection and retry.');
      }
    };

    const loadBrand = async () => {
      try {
        const brandRes = await fetch('/api/portal/brand', { signal });
        if (!brandRes.ok) return;
        const json = await brandRes.json();
        if (json.data?.brand) setBrand(json.data.brand as PortalBrand);
      } catch {
        // Brand is decorative. Paid desks stay gated by the apps catalog.
      }
    };

    const loadPrefs = async () => {
      try {
        const prefRes = await fetch('/api/portal/sidebar-preferences', { signal });
        if (!prefRes.ok) {
          setShowFullCatalog(true);
          return;
        }
        const json = await prefRes.json();
        setShowFullCatalog(json.data?.showFullCatalog !== false);
      } catch {
        setShowFullCatalog(true);
      }
    };

    const loadEnterprise = async () => {
      try {
        const enterpriseRes = await fetch('/api/portal/enterprise', { signal });
        if (!enterpriseRes.ok) {
          setEnterprise(false);
          return;
        }
        const json = await enterpriseRes.json();
        setEnterprise(Boolean(json.data?.enterprise));
      } catch {
        setEnterprise(false);
      }
    };

    try {
      await Promise.all([loadApps(), loadBrand(), loadPrefs(), loadEnterprise()]);
    } finally {
      window.clearTimeout(timeout);
    }
  }, []);

  useEffect(() => {
    setPins(readPortalPins());
    setVisits(readPortalVisits());
    setRailCollapsed(readPortalRailCollapsed());
  }, []);

  useEffect(() => {
    const path = pathname || '/portal';
    if (/^\/portal\/(login|signup|forgot-password|reset-password)\/?$/.test(path)) return;
    setVisits(recordPortalVisit({ href: path, label: portalNavLabelForPath(path) }));
    setOpenSections({});
    setOpenGroups({});
  }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(true);
      }
      if (event.key === 'Escape') setPaletteOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
    void loadCatalog();
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadCatalog]);

  const navGroups = PORTAL_NAV_GROUPS.map((group) => ({
    ...group,
    items: filterPortalNav(enabledApps, group.id, { showFullCatalog, enterprise }),
  })).filter((group) => group.items.length > 0);
  const activeGroup = portalNavGroupForPath(pathname || '/portal');
  const navOptions = { showFullCatalog, enterprise };
  const pinHits = pins.map((href) => ({ href, label: portalNavLabelForPath(href) }));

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

  const persistFullCatalog = async (next: boolean) => {
    setShowFullCatalog(next);
    await fetch('/api/portal/sidebar-preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ showFullCatalog: next }),
    }).catch(() => undefined);
  };

  const authScreen = /^\/portal\/(login|signup|forgot-password|reset-password)\/?$/.test(pathname || '');
  if (authScreen) {
    return <div className="min-h-[100dvh] bg-background">{children}</div>;
  }
  const consoleScreen = /^\/portal\/service\/[^/]+\/console\/?$/.test(pathname || '');

  return (
    <div className={`console-shell min-h-screen${railCollapsed ? ' portal-rail-collapsed' : ''}`} style={brandStyle}>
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
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="p-1.5 rounded hover:bg-muted/60"
            aria-label="Search desks"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="p-1.5 rounded hover:bg-muted/60"
            aria-label="Account menu"
          >
            <User className="h-4 w-4" />
          </button>
        </div>
      </div>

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
        <aside className={`console-rail portal-rail ${railCollapsed ? 'is-collapsed' : ''} ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
          <div className="h-12 px-3 hidden lg:flex items-center border-b border-hairline shrink-0">
            <Link href="/portal" className="inline-flex items-center gap-2 min-w-0">
              <BrandMark className="h-6 w-6" />
              {!railCollapsed ? (
                brand?.logo_url ? (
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
                )
              ) : null}
            </Link>
          </div>

          <PortalNavRail
            pathname={pathname || '/portal'}
            groups={navGroups}
            activeGroup={activeGroup}
            openSections={openSections}
            setOpenSections={setOpenSections}
            openGroups={openGroups}
            setOpenGroups={setOpenGroups}
            collapsed={railCollapsed}
            onToggleCollapsed={() => {
              const next = !railCollapsed;
              setRailCollapsed(next);
              writePortalRailCollapsed(next);
            }}
            pins={pins}
            onTogglePin={(href) => setPins(togglePortalPin(href))}
            visits={visits}
            onOpenSearch={() => setPaletteOpen(true)}
            onNavigate={() => setSidebarOpen(false)}
            brandAccent={brandAccent}
            activeCoreStyle={activeCoreStyle}
          />

          <PortalRailFooter
            collapsed={railCollapsed}
            email={user?.email || ''}
            unreadCount={unreadCount}
            showFullCatalog={showFullCatalog}
            onShowFullCatalog={(next) => { void persistFullCatalog(next); }}
            onSignOut={handleSignOut}
            onNavigate={() => setSidebarOpen(false)}
          />
        </aside>

        {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

        <div className="flex-1 min-w-0">
          <header className="console-topbar hidden lg:flex">
            <button
              type="button"
              className="portal-search-trigger"
              onClick={() => setPaletteOpen(true)}
            >
              <Search className="h-3.5 w-3.5 text-text-muted-v4" />
              <span>Search desks and pages</span>
              <kbd>Ctrl K</kbd>
            </button>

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
            : 'console-page min-w-0 p-4 pb-32 pr-24 sm:p-5 sm:pb-32 sm:pr-28 lg:p-6 lg:pb-32 lg:pr-28 max-w-7xl w-full overflow-x-hidden'}>
            <EntitlementGate
              pathname={pathname || '/portal'}
              enabledApps={enabledApps}
              catalogError={catalogError}
              onRetry={() => {
                setEnabledApps(null);
                setCatalogError(null);
                void loadCatalog();
              }}
            >
              {!consoleScreen ? <DeskOrientation /> : null}
              <DeskLeafNav />
              {children}
            </EntitlementGate>
          </main>
        </div>
      </div>
      <PortalCommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        enabledApps={enabledApps}
        options={navOptions}
        recents={visits}
        pins={pinHits}
      />
      <PortalAssistant />
    </div>
  );
}
