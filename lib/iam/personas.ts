/**
 * What each kind of person can operate today, and what is still not a product surface.
 * Used by the portal access page so nobody is shown a control they do not have.
 */

export interface PersonaSurface {
  id: string;
  title: string;
  can: string[];
  missing: string[];
  home: string;
}

export const PERSONA_SURFACES: PersonaSurface[] = [
  {
    id: 'buyer',
    title: 'Buyer / customer',
    can: ['Buy on /vaulthost checkout', 'See own orders and services', 'Invoices, billing, support tickets', 'Read every stage of the account on /portal/lifecycle and request offboarding'],
    missing: ['Team seats under one company', 'Automatic server deletion. Offboarding stays a request until staff terminates the service.'],
    home: '/portal',
  },
  {
    id: 'reseller',
    title: 'Reseller',
    can: [
      'Dual-track console: commission payable vs credit used/limit',
      'Link customers, create invites, view attributed orders',
      'Append-only ledger + CSV export; GST/TDS payout history',
      'Reseller API /api/v1/reseller with Idempotency-Key and spend caps',
    ],
    missing: ['White-label checkout domain', 'Automatic bank payout (UTR is recorded manually)'],
    home: '/portal/reseller',
  },
  {
    id: 'partner',
    title: 'Partner (infra or delivery)',
    can: ['Apply on /partners', 'See own application status'],
    missing: ['Deal room after approval', 'Capacity listing editor'],
    home: '/portal/partners',
  },
  {
    id: 'investor',
    title: 'Investor',
    can: ['Read this access map. No operating controls.'],
    missing: ['Data room. Nothing is published here, and no figures are invented.'],
    home: '/portal/access',
  },
  {
    id: 'viewer',
    title: 'Staff viewer',
    can: ['Read admin lists and exports when app_metadata role is readonly_admin'],
    missing: ['Write actions. Those stay forbidden without a different staff role.'],
    home: '/admin',
  },
  {
    id: 'staff',
    title: 'Staff (billing, support, ops)',
    can: ['Only the admin actions mapped to that role', 'Destructive actions need a 60-minute PAM grant'],
    missing: ['A single queue that mixes tickets, orders, and nodes for one person'],
    home: '/admin',
  },
  {
    id: 'master',
    title: 'Master admin',
    can: ['Full admin console', 'Issue IAM bindings and PAM grants', 'Authorize resellers'],
    missing: ['Nothing in this list is hidden from master. Standing privilege is audited.'],
    home: '/admin/iam',
  },
];
