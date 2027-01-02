'use client';

import Link from 'next/link';
import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Bell,
  Bot,
  Building2,
  ChevronDown,
  CreditCard,
  Database,
  FolderLock,
  Globe,
  Handshake,
  HardDrive,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Receipt,
  Search,
  Server,
  Shield,
  Star,
  User,
  BarChart3,
  Zap,
} from 'lucide-react';
import {
  PORTAL_NAV_GROUPS,
  PORTAL_NAV_SECTIONS,
  portalNavExpandedByDefault,
  portalNavSectionExpandedByDefault,
  portalNavSectionForGroup,
  type PortalNavGroup,
  type PortalNavSectionId,
} from '@/lib/portal/nav';
import type { PortalVisit } from '@/lib/portal/nav-memory';

export const PORTAL_NAV_ICONS: Record<string, LucideIcon> = {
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
  '/portal/cloud/git': Globe,
  '/portal/cloud/automation': Layers,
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

export type PortalRailItem = {
  href: string;
  label: string;
  group: PortalNavGroup;
};

export type PortalRailGroup = {
  id: PortalNavGroup;
  label: string;
  href: string;
  items: PortalRailItem[];
};

function itemActive(pathname: string, href: string): boolean {
  if (href === '/portal') return pathname === '/portal' || pathname === '/portal/dashboard' || pathname === '/portal/';
  if (href === '/portal/cloud') return pathname === '/portal/cloud' || pathname === '/portal/cloud/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function PortalNavRail({
  pathname,
  groups,
  activeGroup,
  openSections,
  setOpenSections,
  openGroups,
  setOpenGroups,
  collapsed,
  onToggleCollapsed,
  pins,
  onTogglePin,
  visits,
  onOpenSearch,
  onNavigate,
  brandAccent,
  activeCoreStyle,
}: {
  pathname: string;
  groups: PortalRailGroup[];
  activeGroup: PortalNavGroup;
  openSections: Partial<Record<PortalNavSectionId, boolean>>;
  setOpenSections: (next: Partial<Record<PortalNavSectionId, boolean>> | ((prev: Partial<Record<PortalNavSectionId, boolean>>) => Partial<Record<PortalNavSectionId, boolean>>)) => void;
  openGroups: Record<string, boolean>;
  setOpenGroups: (next: Record<string, boolean> | ((prev: Record<string, boolean>) => Record<string, boolean>)) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  pins: string[];
  onTogglePin: (href: string) => void;
  visits: PortalVisit[];
  onOpenSearch: () => void;
  onNavigate: () => void;
  brandAccent?: string;
  activeCoreStyle?: CSSProperties;
}) {
  const activeSection = portalNavSectionForGroup(activeGroup);
  const groupById = new Map(groups.map((group) => [group.id, group]));
  const pinItems = pins
    .map((href) => {
      for (const group of groups) {
        const item = group.items.find((row) => row.href === href);
        if (item) return item;
      }
      return { href, label: href.split('/').filter(Boolean).slice(-1)[0] || href, group: activeGroup };
    })
    .filter((item, index, list) => list.findIndex((row) => row.href === item.href) === index);

  const renderItem = (item: PortalRailItem, opts?: { pin?: boolean }) => {
    const active = itemActive(pathname, item.href);
    const Icon = PORTAL_NAV_ICONS[item.href] || LayoutDashboard;
    const pinned = pins.includes(item.href);
    return (
      <div key={item.href} className="portal-nav-item">
        <Link
          href={item.href}
          onClick={onNavigate}
          data-active={active}
          aria-current={active ? 'page' : undefined}
          title={collapsed ? item.label : undefined}
          className="console-nav-link"
          style={active && brandAccent ? activeCoreStyle : undefined}
        >
          <Icon className="h-3.5 w-3.5 shrink-0" />
          {!collapsed ? <span className="truncate">{item.label}</span> : null}
        </Link>
        {!collapsed && opts?.pin !== false ? (
          <button
            type="button"
            className="portal-pin"
            aria-label={pinned ? `Unpin ${item.label}` : `Pin ${item.label}`}
            onClick={() => onTogglePin(item.href)}
          >
            {pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
          </button>
        ) : null}
      </div>
    );
  };

  return (
    <nav className="portal-rail-nav terminal-scrollbar" aria-label="Portal">
      <div className="portal-rail-tools">
        <button type="button" className="console-nav-link" onClick={onOpenSearch} title="Search desks">
          <Search className="h-3.5 w-3.5" />
          {!collapsed ? <span>Search</span> : null}
          {!collapsed ? <kbd className="portal-kbd">Ctrl K</kbd> : null}
        </button>
        <button
          type="button"
          className="console-nav-link hidden lg:flex"
          onClick={onToggleCollapsed}
          aria-pressed={collapsed}
          title={collapsed ? 'Expand menu' : 'Collapse menu'}
        >
          {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
          {!collapsed ? <span>Collapse</span> : null}
        </button>
      </div>

      {!collapsed && pinItems.length > 0 ? (
        <div className="portal-rail-block">
          <p className="console-section-label">
            <Star className="inline h-3 w-3 mr-1" />
            Pinned
          </p>
          {pinItems.map((item) => renderItem(item))}
        </div>
      ) : null}

      {!collapsed && visits.length > 0 ? (
        <div className="portal-rail-block">
          <p className="console-section-label">Recent</p>
          {visits.slice(0, 4).map((visit) =>
            renderItem({ href: visit.href, label: visit.label, group: activeGroup }, { pin: false })
          )}
        </div>
      ) : null}

      {PORTAL_NAV_SECTIONS.map((section) => {
        const sectionGroups = section.groups
          .map((id) => groupById.get(id))
          .filter((group): group is PortalRailGroup => Boolean(group && group.items.length));
        if (sectionGroups.length === 0) return null;
        const expanded = openSections[section.id] ?? portalNavSectionExpandedByDefault(section.id, activeSection);
        const workspace = section.id === 'workspace';
        return (
          <div key={section.id} className="portal-rail-block">
            {!workspace ? (
              <button
                type="button"
                className="portal-section-toggle"
                aria-expanded={expanded}
                title={section.hint}
                onClick={() =>
                  setOpenSections((prev) => ({
                    workspace: prev.workspace,
                    [section.id]: !expanded,
                  }))
                }
              >
                {!collapsed ? <span>{section.label}</span> : <span className="portal-section-short">{section.label.slice(0, 1)}</span>}
                {!collapsed ? <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${expanded ? '' : '-rotate-90'}`} /> : null}
              </button>
            ) : !collapsed ? (
              <p className="console-section-label">{section.label}</p>
            ) : null}
            <div className="portal-nav-fold" data-open={workspace || expanded || collapsed ? 'true' : 'false'}>
              <div>
                {sectionGroups.map((group) => {
                  const groupOpen =
                    workspace || collapsed
                      ? true
                      : openGroups[group.id] ?? portalNavExpandedByDefault(group.id, activeGroup);
                  if (collapsed && workspace) {
                    return group.items.map((item) => renderItem(item));
                  }
                  if (collapsed) {
                    return (
                      <Link
                        key={group.id}
                        href={group.href}
                        onClick={onNavigate}
                        className="console-nav-link"
                        data-active={activeGroup === group.id || undefined}
                        title={group.label}
                      >
                        <span className="portal-section-short">{group.label.slice(0, 1)}</span>
                      </Link>
                    );
                  }
                  if (workspace || group.items.length === 1) {
                    return group.items.map((item) => renderItem(item));
                  }
                  return (
                    <div key={group.id} className="portal-group">
                      <div className="portal-group-head">
                        <button
                          type="button"
                          className="portal-group-chevron"
                          aria-expanded={groupOpen}
                          aria-label={groupOpen ? `Hide ${group.label}` : `Show ${group.label}`}
                          onClick={() => setOpenGroups((prev) => ({ ...prev, [group.id]: !groupOpen }))}
                        >
                          <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${groupOpen ? '' : '-rotate-90'}`} />
                        </button>
                        <Link
                          href={group.href}
                          onClick={onNavigate}
                          className="portal-group-link"
                          data-active={activeGroup === group.id || undefined}
                          title={group.label}
                        >
                          {group.label}
                        </Link>
                      </div>
                      <div className="portal-nav-fold" data-open={groupOpen ? 'true' : 'false'}>
                        <div>{group.items.map((item) => renderItem(item))}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })}
    </nav>
  );
}

export function PortalRailFooter({
  collapsed,
  email,
  unreadCount,
  showFullCatalog,
  onShowFullCatalog,
  onSignOut,
  onNavigate,
}: {
  collapsed: boolean;
  email: string;
  unreadCount: number;
  showFullCatalog: boolean;
  onShowFullCatalog: (next: boolean) => void;
  onSignOut: () => void;
  onNavigate: () => void;
}) {
  return (
    <div className="p-2 border-t border-hairline space-y-0.5 shrink-0">
      {!collapsed ? (
        <p className="px-2.5 pb-1 text-[10px] text-text-muted-v4 truncate" title={email || undefined}>
          {email || '…'}
        </p>
      ) : null}
      <Link href="/portal/notifications" onClick={onNavigate} className="console-nav-link" title="Notifications">
        <Bell className="h-3.5 w-3.5" />
        {!collapsed ? 'Notifications' : null}
        {!collapsed && unreadCount > 0 ? <span className="ml-auto text-[10px] text-signal">{unreadCount}</span> : null}
      </Link>
      {!collapsed ? (
        <label className="console-nav-link cursor-pointer">
          <input
            type="checkbox"
            className="h-3.5 w-3.5"
            checked={showFullCatalog}
            onChange={(event) => onShowFullCatalog(event.target.checked)}
          />
          Show unpaid desks
        </label>
      ) : null}
      <Link href="/portal/profile" onClick={onNavigate} className="console-nav-link" title="Profile">
        <User className="h-3.5 w-3.5" />
        {!collapsed ? 'Profile' : null}
      </Link>
      <Link href="/vaulthost" className="console-nav-link" title="Browse plans">
        <Server className="h-3.5 w-3.5" />
        {!collapsed ? 'Browse plans' : null}
      </Link>
      <button type="button" onClick={onSignOut} className="console-nav-link hover:!text-bad" title="Sign out">
        <LogOut className="h-3.5 w-3.5" />
        {!collapsed ? 'Sign out' : null}
      </button>
    </div>
  );
}

export { PORTAL_NAV_GROUPS };
