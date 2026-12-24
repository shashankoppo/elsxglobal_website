/**
 * Canonical product routes the agent may cite. These are live app paths,
 * not marketing claims.
 */

export type ProductRoute = {
  id: string;
  title: string;
  href: string;
  audience: 'public' | 'portal' | 'admin';
  keywords: string[];
  steps: string[];
};

export const PRODUCT_ROUTES: ProductRoute[] = [
  {
    id: 'signup',
    title: 'Create a VaultHost account',
    href: '/portal/signup',
    audience: 'public',
    keywords: ['signup', 'sign up', 'register', 'create account', 'account', 'onboard', 'join'],
    steps: [
      'Open /portal/signup.',
      'Create the account with email and password, then sign in at /portal/login.',
      'Browse plans at /vaulthost/pricing and start checkout from a published plan.',
    ],
  },
  {
    id: 'login',
    title: 'Sign in to the customer portal',
    href: '/portal/login',
    audience: 'public',
    keywords: ['login', 'sign in', 'portal', 'password'],
    steps: ['Open /portal/login.', 'Use the account email. Reset is /portal/forgot-password.'],
  },
  {
    id: 'pricing',
    title: 'Published VaultHost plans',
    href: '/vaulthost/pricing',
    audience: 'public',
    keywords: ['pricing', 'plans', 'price', 'vps', 'buy', 'checkout', 'cost'],
    steps: [
      'Open /vaulthost/pricing for the live catalog.',
      'Checkout starts at /vaulthost/checkout?plan=<plan-id> after sign-in.',
    ],
  },
  {
    id: 'status',
    title: 'Live platform status',
    href: '/vaulthost/status',
    audience: 'public',
    keywords: ['status', 'uptime', 'outage', 'health', 'incident'],
    steps: [
      'Open /vaulthost/status for live probes.',
      'The JSON contract is GET /api/status. /status redirects to the live page.',
    ],
  },
  {
    id: 'cdn',
    title: 'VaultEdge hub and CDN policy checkout',
    href: '/vaulthost/edge',
    audience: 'public',
    keywords: ['cdn', 'edge', 'cache', 'inventory'],
    steps: [
      'Open /vaulthost/edge for the Edge hub. There is no Edge SKU and no live global fabric.',
      'CDN policy plans live on /vaulthost/cdn. Checkout is /vaulthost/checkout?plan=cdn-starter and requires beta acknowledgement.',
    ],
  },
  {
    id: 'kb',
    title: 'Knowledge base',
    href: '/vaulthost/kb',
    audience: 'public',
    keywords: ['kb', 'docs', 'guide', 'documentation', 'how to'],
    steps: ['Open /vaulthost/kb and pick a guide with published steps.'],
  },
  {
    id: 'contact',
    title: 'Contact and consultation',
    href: '/contact',
    audience: 'public',
    keywords: ['contact', 'consult', 'sales', 'support email', 'phone'],
    steps: ['Open /contact or use the support email and phone from get_contact.'],
  },
  {
    id: 'portal-services',
    title: 'Customer services',
    href: '/portal/services',
    audience: 'portal',
    keywords: ['services', 'server', 'vps', 'hostname', 'credentials'],
    steps: ['Sign in, then open /portal/services for machines already on the account.'],
  },
  {
    id: 'portal-support',
    title: 'Customer support tickets',
    href: '/portal/support',
    audience: 'portal',
    keywords: ['ticket', 'support', 'help'],
    steps: ['Open /portal/support or ask the portal agent to open a ticket.'],
  },
  {
    id: 'portal-invoices',
    title: 'Customer invoices',
    href: '/portal/invoices',
    audience: 'portal',
    keywords: ['invoice', 'gst', 'billing', 'receipt'],
    steps: ['Open /portal/invoices after sign-in.'],
  },
  {
    id: 'admin-orders',
    title: 'Admin orders desk',
    href: '/admin/orders/',
    audience: 'admin',
    keywords: ['orders', 'fulfill', 'pending payment', 'deliver'],
    steps: ['Open /admin/orders/ to review payment and fulfillment.'],
  },
  {
    id: 'admin-tickets',
    title: 'Admin support desk',
    href: '/admin/tickets/',
    audience: 'admin',
    keywords: ['tickets', 'support queue', 'sla'],
    steps: ['Open /admin/tickets/ for the staff queue.'],
  },
  {
    id: 'admin-approvals',
    title: 'Action Gateway approvals',
    href: '/admin/approval-queue/',
    audience: 'admin',
    keywords: ['approval', 'dual control', 'action gateway', 'pending'],
    steps: ['Open /admin/approval-queue/ for Tier 2/3 approvals.'],
  },
  {
    id: 'admin-provisioning',
    title: 'Provisioning settings',
    href: '/admin/settings-provisioning/',
    audience: 'admin',
    keywords: ['litellm', 'provisioning', 'probe', 'master key'],
    steps: ['Open /admin/settings-provisioning/, save LiteLLM URL + key, then Probe.'],
  },
  {
    id: 'admin-ai',
    title: 'AI Gateway and autonomy',
    href: '/admin/ai-governance/',
    audience: 'admin',
    keywords: ['ai gateway', 'autonomy', 'sync models', 'agent'],
    steps: ['Open /admin/ai-governance/ to Probe, Sync models, and set autonomy.'],
  },
];

function scoreRoute(query: string, route: ProductRoute): number {
  const q = query.toLowerCase();
  let score = 0;
  if (q.includes(route.id)) score += 3;
  if (q.includes(route.href.toLowerCase())) score += 4;
  for (const kw of route.keywords) {
    if (q.includes(kw)) score += kw.includes(' ') ? 3 : 2;
  }
  const titleTokens = route.title.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 3);
  for (const t of titleTokens) {
    if (q.includes(t)) score += 1;
  }
  return score;
}

export function searchProductRoutes(
  query: string,
  opts?: { persona?: 'marketing' | 'portal' | 'admin'; limit?: number }
): ProductRoute[] {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const persona = opts?.persona || 'marketing';
  const allowed = PRODUCT_ROUTES.filter((r) => {
    if (r.audience === 'public') return true;
    if (r.audience === 'portal') return persona === 'portal' || persona === 'admin';
    return persona === 'admin';
  });
  return allowed
    .map((route) => ({ route, score: scoreRoute(q, route) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(8, Math.max(1, opts?.limit || 5)))
    .map((row) => row.route);
}

export function formatProductRoutesForPrompt(routes: ProductRoute[]): string {
  if (!routes.length) return '';
  const lines = routes.map(
    (r, i) =>
      `${i + 1}. ${r.title} → ${r.href}\n   ${r.steps.join(' ')}`
  );
  return `Product routes (cite these paths; they are live):\n${lines.join('\n')}`;
}
