'use client';

import { useState, useEffect, type CSSProperties } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { Logo } from '@/components/site/logo';
import { filterPortalNav } from '@/lib/portal/nav';
import { PortalAssistant } from '@/components/portal/portal-assistant';
import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard, Server, Globe, Receipt, Bell, Menu, X,
  Search, User, LogOut, ChevronDown, Shield, Database, Mail,
  CreditCard, Zap, HardDrive, Bot, Lock, Layers, Handshake, Building2,
  BarChart3,
} from 'lucide-react';

const NAV_ICONS: Record<string, LucideIcon> = {
  '/portal': LayoutDashboard,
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
  '/portal/cloud/tunnels': Lock,
  '/portal/cloud/containers': Server,
  '/portal/cloud/queues': Layers,
  '/portal/cloud/kv': Database,
  '/portal/cloud/pages': Globe,
  '/portal/service': Server,
  '/portal/deploy': Server,
  '/portal/billing': CreditCard,
  '/portal/retainers': Handshake,
  '/portal/credit-notes': Receipt,
  '/portal/usage': Receipt,
  '/portal/invoice': Receipt,
  '/portal/support': Mail,
  '/portal/lifecycle': Shield,
  '/vaulthost/kb': Mail,
  '/portal/marketplace': Layers,
  '/portal/referrals': Handshake,
  '/portal/deal-room': Shield,
  '/portal/partners': Handshake,
  '/portal/partners/settings': Building2,
  '/portal/organization': Building2,
  '/portal/reseller': Handshake,
  '/portal/manage': Layers,
  '/portal/sops': Shield,
  '/portal/company': Handshake,
  '/portal/data-room': Shield,
  '/portal/opensource': Layers,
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
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const init = async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        setUser({ email: data.user.email || '' });
        const { count } = await supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', data.user.id)
          .eq('read', false);
        setUnreadCount(typeof count === 'number' ? count : 0);
      }
      try {
        const [brandRes, appsRes] = await Promise.all([
          fetch('/api/portal/brand'),
          fetch('/api/portal/apps'),
        ]);
        if (brandRes.ok) {
          const json = await brandRes.json();
          if (json.data?.brand) setBrand(json.data.brand as PortalBrand);
        }
        if (appsRes.ok) {
          const json = await appsRes.json();
          const ids = new Set<string>(
            (json.data?.apps || []).map((a: { id: string }) => String(a.id))
          );
          setEnabledApps(ids);
        } else {
          setEnabledApps(null);
        }
      } catch {
        /* keep platform chrome + fail-open nav */
        setEnabledApps(null);
      }
    };
    init();
  }, []);

  const coreNav = filterPortalNav(enabledApps, 'core').map((item) => ({
    ...item,
    icon: NAV_ICONS[item.href] || LayoutDashboard,
  }));
  const cloudNav = filterPortalNav(enabledApps, 'cloud').map((item) => ({
    ...item,
    icon: NAV_ICONS[item.href] || Layers,
  }));
  const operationsNav = filterPortalNav(enabledApps, 'account').map((item) => ({
    ...item,
    icon: NAV_ICONS[item.href] || Shield,
  }));

  const brandName = brand?.display_name || 'ELSxGlobal';
  const branded = Boolean(brand?.source && brand.source !== 'platform');
  const brandAccent = brand?.primary_color || undefined;
  const brandStyle: CSSProperties | undefined = brandAccent
    ? ({ ['--brand-accent']: brandAccent } as CSSProperties)
    : undefined;
  const activeCoreClass = branded && brandAccent
    ? 'border text-xs font-medium'
    : 'bg-primary/10 text-primary border border-primary/20';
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
    if (search.trim()) router.push(`/vaulthost/kb?q=${encodeURIComponent(search)}`);
  };

  const authScreen = /^\/portal\/(login|signup|forgot-password|reset-password)\/?$/.test(pathname || '');
  if (authScreen) {
    return <div className="min-h-[100dvh] bg-background">{children}</div>;
  }

  return (
    <div className="min-h-screen bg-background" style={brandStyle}>
      {/* Mobile header */}
      <div className="lg:hidden flex items-center justify-between px-4 h-16 border-b border-border bg-background/90 backdrop-blur sticky top-0 z-50">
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

        <div className="flex items-center gap-1.5">
          <Link
            href="/portal/notifications"
            className="p-2 rounded-lg hover:bg-muted transition-colors relative text-muted-foreground hover:text-foreground"
            aria-label={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-signal" />
            )}
          </Link>

          <button
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="flex items-center gap-1 p-1 rounded-lg hover:bg-muted transition-colors"
            aria-label="User menu"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 border border-primary/20">
              <User className="h-3.5 w-3.5 text-primary" />
            </div>
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          </button>
        </div>
      </div>

      {/* User dropdown for both mobile & desktop */}
      {userMenuOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
          <div className="fixed right-4 sm:right-6 lg:right-8 top-16 mt-2 w-56 liquid-glass-strong rounded-2xl p-2 z-50 shadow-2xl bg-ink-surface/98 border border-hairline animate-fade-in">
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
        <aside className={`fixed lg:sticky top-16 lg:top-0 left-0 h-[calc(100dvh-4rem)] lg:h-screen w-64 max-w-[85vw] border-r border-border bg-background/95 lg:bg-muted/20 backdrop-blur lg:backdrop-blur-none z-40 transition-transform flex flex-col ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
          <div className="p-6 hidden lg:block">
            <Link href="/portal" className="inline-flex items-center gap-2.5 min-w-0">
              <BrandMark className="h-8 w-8" />
              {brand?.logo_url ? (
                <span className="font-semibold truncate">{brandName}</span>
              ) : brand?.source && brand.source !== 'platform' ? (
                <span
                  className="font-semibold truncate"
                  style={brand.primary_color ? { color: brand.primary_color } : undefined}
                >
                  {brandName}
                </span>
              ) : (
                <span className="font-semibold">
                  ELS<span className="text-primary">x</span>Global
                </span>
              )}
            </Link>
            {brand?.tagline && brand.source !== 'platform' && (
              <p className="text-[11px] text-muted-foreground mt-2 line-clamp-2">{brand.tagline}</p>
            )}
          </div>

          <div className="px-4 mb-3 hidden lg:block">
            <div className="liquid-glass rounded-xl p-3">
              <p className="text-[11px] text-muted-foreground">Signed in as</p>
              <p className="text-xs font-medium truncate">{user?.email || 'Loading...'}</p>
            </div>
          </div>

          <nav className="px-3 space-y-4 flex-1 overflow-y-auto terminal-scrollbar pr-2">
            {/* Core */}
            <div className="space-y-1">
              {coreNav.map((item) => {
                const active = pathname === item.href || (item.href === '/portal' && pathname === '/portal/dashboard');
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? activeCoreClass
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                    }`}
                    style={active ? activeCoreStyle : undefined}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </div>

            {/* Cloud & Edge Platform */}
            <div className="space-y-1">
              <p className="text-[10px] uppercase font-mono font-semibold tracking-wider text-signal px-3 mb-1">
                Cloud &amp; Edge
              </p>
              {cloudNav.map((item) => {
                const active = pathname === item.href || (item.href !== '/portal/cloud' && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${active ? 'bg-signal/15 text-signal border border-signal/30' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
                  >
                    <item.icon className="h-3.5 w-3.5" />
                    {item.label}
                  </Link>
                );
              })}
            </div>

            {/* Operations */}
            <div className="space-y-1">
              <p className="text-[10px] uppercase font-mono font-semibold tracking-wider text-muted-foreground px-3 mb-1">
                Hosting &amp; Account
              </p>
              {operationsNav.map((item) => {
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? activeCoreClass
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                    }`}
                    style={active ? activeCoreStyle : undefined}
                  >
                    <item.icon className="h-3.5 w-3.5" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </nav>

          <div className="p-4 border-t border-border space-y-1">
            <Link href="/vaulthost" className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">
              <Server className="h-4 w-4" />Browse Plans
            </Link>
            <button onClick={handleSignOut} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-red-500 hover:bg-red-500/5 transition-colors">
              <LogOut className="h-4 w-4" />Sign Out
            </button>
          </div>
        </aside>

        {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

        {/* Main content area */}
        <div className="flex-1 min-w-0">
          {/* Topbar — Desktop only */}
          <header className="hidden lg:block sticky top-0 z-30 bg-background/80 backdrop-blur border-b border-border">
            <div className="flex items-center justify-between px-4 sm:px-6 lg:px-8 h-16">
              <form onSubmit={handleSearch} className="flex-1 max-w-md">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search knowledge base..."
                    className="w-full pl-10 pr-4 py-2 rounded-xl bg-muted/30 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </form>

              <div className="flex items-center gap-2">
                <Link
                  href="/portal/notifications"
                  className="p-2 rounded-lg hover:bg-muted transition-colors relative"
                  aria-label={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
                  )}
                </Link>

                {/* User dropdown desktop toggle */}
                <button
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-muted transition-colors"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 border border-primary/20">
                    <User className="h-4 w-4 text-primary" />
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </div>
            </div>
          </header>

          {/* Page content */}
          <main className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full min-w-0 overflow-x-hidden">
            {children}
          </main>
        </div>
      </div>
      <PortalAssistant />
    </div>
  );
}
