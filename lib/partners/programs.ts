/**
 * Partner program catalog — single source for marketing, portal, and admin.
 * Public copy matches shipped apply → staff review → authorize paths.
 * No public commission rate, wholesale discount, or unpublished merchant-of-record checkout.
 */

export type PartnerProgramId = 'reseller' | 'infra' | 'delivery';

export interface PartnerProgram {
  id: PartnerProgramId;
  name: string;
  audience: string;
  summary: string;
  youBring: string[];
  weProvide: string[];
  commercial: string;
  sla: string;
  orchestration: string;
}

export const PARTNER_PROGRAMS: PartnerProgram[] = [
  {
    id: 'reseller',
    name: 'Reseller office',
    audience: 'Agencies and regional sellers who want a staff-authorized VaultHost office after a reviewed application.',
    summary:
      'Apply with jurisdiction tax identity. Staff authorize an active reseller on a registered portal user. Buying reseller-hosting-starter writes a paid service row. It does not open the office. After authorization, the storefront slug shows brand kit and registry list prices. Checkout stays on VaultHost.',
    youBring: [
      'A registered business and a valid tax identity in your jurisdiction',
      'A portal account whose email matches the application contact',
      'Customer first response on the relationship you already own',
    ],
    weProvide: [
      'Staff review of the application, then an active reseller row when authorized',
      'Signed-in office at /portal/reseller: customers, orders, catalog, ledger, keys, brand, storefront, webhooks',
      'Public storefront /r/[slug] with brand kit and registry list prices',
      'Dual-track ledger: commission payable vs credit used. Staff record GST/TDS payouts',
    ],
    commercial:
      'This catalog does not publish a commission rate, a partner count, or a wholesale discount. Margin and credit limits are set on the authorized reseller record. India accounts: INR+GST with GSTIN. International partners supply local tax identity. Platform settlement remains INR via Razorpay. Custom-domain merchant-of-record checkout is not published.',
    sla: 'Customer-facing availability follows published VaultHost terms. This catalog does not publish a reseller-specific uptime figure. Reseller-caused misconfiguration is outside platform credits.',
    orchestration:
      'Every paid order is claimed once and provisioned through the active fulfillment mode. Default fulfillment is staff-managed until a node adapter is assigned. Partners do not bypass that plane. Brand kit is portal chrome, not a private checkout host.',
  },
  {
    id: 'infra',
    name: 'Infrastructure collaboration',
    audience: 'Operators with documented capacity who want staff to review a collaboration application.',
    summary:
      'Submit capacity notes with jurisdiction tax identity. Staff review the application. Approving a record opens a signed-in operations desk for capacity and escalation items. It does not attach a public marketplace listing, a customer-facing node catalog, or a payout rail. Infrastructure nodes stay on the staff registry. Default fulfillment is staff-managed until a node adapter is assigned.',
    youBring: [
      'Documented capacity, region, and a reachable operations contact',
      'Jurisdiction tax identity',
      'No customer-data use beyond delivering a contracted resource',
    ],
    weProvide: [
      'A pending application row that staff can review',
      'A signed-in operations desk after approval, for capacity and escalation items',
      'Staff-managed infrastructure node registry after a separate staff action. A public capacity marketplace is not published',
    ],
    commercial:
      'This catalog does not publish a provider payout share, a listing price, or a “cheaper than hyperscale” claim. Customer prices stay on the plan registry. ELSxGlobal remains merchant of record on VaultHost checkout.',
    sla: 'This catalog does not publish a provider SLA credit table. Platform availability figures stay in the claims registry.',
    orchestration:
      'Paid orders are claimed once. Staff attach nodes when auto fulfillment is in use. An approved application does not provision around that plane.',
  },
  {
    id: 'delivery',
    name: 'Delivery partners',
    audience: 'Engineering, support, and operations firms that want staff to review scoped delivery interest.',
    summary:
      'Submit a delivery application with named contacts and jurisdiction tax identity. Staff review the record. Approving it opens a signed-in operations desk for scoped work requests. It does not publish an incentive rate or start unsupervised delivery. Customer staff hours remain support and DevOps retainers.',
    youBring: [
      'Named leads, a security contact, and jurisdiction tax identity',
      'Acceptance of customer confidentiality and data-handling rules',
      'A portal account if staff later need a signed-in desk',
    ],
    weProvide: [
      'A pending application row that staff can review',
      'A signed-in operations desk after approval, for scoped work requests. A public delivery marketplace is not published',
      'Retainer SKUs when the customer buys staff hours from the plan registry',
    ],
    commercial:
      'This catalog does not publish a blanket incentive, referral margin, or delivery rate. Scoped work is quoted by sales. Non-quoted work does not create a public payout.',
    sla: 'Response and restore targets, if any, stay on a written statement of work. This catalog does not publish a partner response clock.',
    orchestration:
      'Customer-facing delivery stays accountable to a named human. Assistants may draft steps. An approved application is not unsupervised autopilot.',
  },
];

export const PARTNER_JURISDICTIONS = [
  { code: 'IN', label: 'India — GSTIN required' },
  { code: 'AE', label: 'United Arab Emirates — TRN' },
  { code: 'SG', label: 'Singapore — GST / UEN' },
  { code: 'US', label: 'United States — EIN' },
  { code: 'GB', label: 'United Kingdom — VAT' },
  { code: 'EU', label: 'European Union — VAT' },
  { code: 'AU', label: 'Australia — ABN' },
  { code: 'OTHER', label: 'Other — local tax identity' },
] as const;

export function programById(id: string): PartnerProgram | undefined {
  return PARTNER_PROGRAMS.find((p) => p.id === id);
}
