/**
 * Presentation layer over ADMIN_NAV. Related desks share one sidebar entry and
 * appear as tabs at the top of the page. Every desk keeps its own route.
 */
import type { AdminNavItem, AdminNavSection } from '@/lib/admin/nav';
import { catalogAdminHubs } from '@/lib/admin/catalogDesk';

export type NavHubDef = { id: string; label: string; icon: string; items: string[] };
export type NavGroupDef = { title: string; hubs: NavHubDef[] };

export type NavHub = NavHubDef & { entries: AdminNavItem[] };
export type NavGroup = { title: string; hubs: NavHub[] };

export const ADMIN_HUBS: NavGroupDef[] = [
  {
    title: 'Daily work',
    hubs: [
      { id: 'home', label: 'Overview', icon: 'overview', items: ['overview', 'backend'] },
      { id: 'daily', label: 'Daily operations', icon: 'daily-ops', items: ['daily-ops', 'notifications'] },
      { id: 'approvals', label: 'Approvals', icon: 'approval-queue', items: ['approval-queue', 'actions'] },
    ],
  },
  {
    title: 'Customers',
    hubs: [
      { id: 'customers', label: 'Customers', icon: 'users', items: ['users', 'lifecycle', 'onboarding'] },
      { id: 'support', label: 'Support', icon: 'tickets', items: ['tickets', 'macros'] },
      { id: 'sales', label: 'Sales', icon: 'leads', items: ['leads', 'quotes', 'referrals'] },
      { id: 'partners', label: 'Partners', icon: 'partners', items: ['partners', 'brand'] },
    ],
  },
  {
    title: 'Commerce',
    hubs: [
      { id: 'orders', label: 'Orders', icon: 'orders', items: ['orders'] },
      { id: 'services', label: 'Services', icon: 'services', items: ['services', 'hosting-power', 'retainers'] },
      { id: 'domains', label: 'Domains', icon: 'domains', items: ['domains'] },
      { id: 'finance', label: 'Finance', icon: 'invoices', items: ['invoices', 'payments', 'billing', 'credit-notes', 'usage'] },
      { id: 'catalog', label: 'Catalog', icon: 'plans', items: ['plans', 'addons', 'coupons', 'sync'] },
    ],
  },
  {
    title: 'Cloud',
    hubs: [
      { id: 'fleet', label: 'Fleet', icon: 'cloud', items: ['cloud', 'settings-nodes'] },
      { id: 'compute', label: 'Compute', icon: 'workers', items: ['workers', 'pages', 'containers', 'ai-governance'] },
      { id: 'network', label: 'Network & security', icon: 'dns', items: ['dns', 'dns-records', 'subdomains', 'tunnels', 'cdn', 'waf', 'onion', 'security'] },
      { id: 'data', label: 'Data', icon: 'storage', items: ['storage', 'databases', 'kv', 'queues'] },
    ],
  },
  {
    title: 'Catalog desks',
    hubs: catalogAdminHubs(),
  },
  {
    title: 'Licensed products',
    hubs: [
      { id: 'licensed', label: 'Products', icon: 'licenses', items: ['licenses', 'vdr', 'deal-rooms', 'analytics'] },
      { id: 'apps', label: 'Apps', icon: 'apps', items: ['apps', 'marketplace', 'opensource'] },
    ],
  },
  {
    title: 'Platform',
    hubs: [
      { id: 'health', label: 'System health', icon: 'ops', items: ['ops', 'orchestration', 'terminal', 'sops'] },
      { id: 'automation', label: 'Automation', icon: 'automation', items: ['automation', 'connectors', 'allocations', 'models'] },
      { id: 'mail', label: 'Mail', icon: 'emails', items: ['emails'] },
      { id: 'team', label: 'Team & audit', icon: 'staff', items: ['staff', 'access', 'iam', 'activity', 'logs'] },
      { id: 'settings', label: 'Settings', icon: 'settings-site', items: ['settings-site', 'settings-payment', 'settings-platform', 'settings-provisioning', 'settings-integrations', 'settings-access'] },
    ],
  },
];

export function buildNavHubs(sections: AdminNavSection[]): NavGroup[] {
  const byId = new Map(sections.flatMap((s) => s.items).map((item) => [item.id, item]));
  const used = new Set<string>();
  const groups: NavGroup[] = ADMIN_HUBS.map((group) => ({
    title: group.title,
    hubs: group.hubs
      .map((hub) => {
        const entries = hub.items.map((id) => byId.get(id)).filter((x): x is AdminNavItem => Boolean(x));
        entries.forEach((e) => used.add(e.id));
        return { ...hub, entries };
      })
      .filter((hub) => hub.entries.length > 0),
  }));
  const rest = [...byId.values()].filter((item) => !used.has(item.id));
  if (rest.length) {
    groups.push({
      title: 'More',
      hubs: rest.map((item) => ({ id: item.id, label: item.label, icon: item.id, items: [item.id], entries: [item] })),
    });
  }
  return groups.filter((g) => g.hubs.length > 0);
}

export function findNavHub(groups: NavGroup[], id: string): { group: NavGroup; hub: NavHub } | null {
  for (const group of groups) {
    for (const hub of group.hubs) if (hub.entries.some((e) => e.id === id)) return { group, hub };
  }
  return null;
}
