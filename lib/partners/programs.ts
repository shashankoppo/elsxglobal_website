/**
 * Partner program catalog — single source for marketing, portal, and admin.
 * Incentives and SLAs are contractual bands, not public performance claims.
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
    name: 'Reseller & white-label',
    audience: 'Agencies, MSPs, and regional sellers who want VaultHost under their own customer relationship.',
    summary:
      'Sell VaultHost plans on agreed wholesale terms. You own the customer conversation. ELSxGlobal remains the platform and merchant of record unless a written addendum says otherwise.',
    youBring: [
      'A registered business and a valid tax identity in your jurisdiction',
      'Customer support for first response on your brand',
      'Accurate order data through the portal or partner API',
    ],
    weProvide: [
      'Wholesale margin set per account (not a public discount race)',
      'Dual-track ledger: commission payable vs credit used/limit, GST/TDS payout records',
      'Portal, reseller API (/api/v1/reseller), invites, and orchestration fulfillment',
      'Brand kit boundaries for co-branded checkout (custom domain still requires MoR addendum)',
    ],
    commercial:
      'Margin and credit limits are set on the partner record. India accounts: INR+GST with GSTIN. International partners: tax identity (VAT/EIN/TRN/UEN) is captured; platform settlement remains INR via Razorpay unless a separate MoR contract is signed.',
    sla: 'Customer-facing uptime follows the published VaultHost terms. Reseller-caused misconfiguration is outside platform credits.',
    orchestration:
      'Every paid order is claimed once by the orchestration plane (claim_order_for_fulfillment) and provisioned through the active fulfillment mode. Partners do not bypass that plane.',
  },
  {
    id: 'infra',
    name: 'Infrastructure collaboration',
    audience: 'Operators with real capacity — compute, network, storage, or colocation — who want to sell through ELSxGlobal.',
    summary:
      'List capacity on our commercial terms. We route demand. You operate the metal or facility you attest. Customers buy from ELSxGlobal unless a marketplace addendum assigns merchant-of-record to you.',
    youBring: [
      'Documented capacity, region, and a reachable operations contact',
      'A written commitment to the SLA tier you select',
      'No customer-data use beyond delivering the contracted resource',
    ],
    weProvide: [
      'Demand routing through the orchestration and catalog layers',
      'Commercial wrapper, invoicing, and dispute path',
      'Removal of listings that miss the contracted SLA',
    ],
    commercial:
      'Payout is the contracted share after tax withholding required in the provider’s jurisdiction. ELSxGlobal sets customer price. Providers do not set a public “cheaper than hyperscale” claim.',
    sla: 'Missed provider SLA becomes a service credit deducted from the next payout, capped by the collaboration agreement.',
    orchestration:
      'Capacity is attached as an infrastructure node or partner pool. The orchestration plane chooses the node. Providers do not provision around it.',
  },
  {
    id: 'delivery',
    name: 'Delivery & outsourcing partners',
    audience: 'Engineering, support, and operations firms that want ELSxGlobal work under incentive terms.',
    summary:
      'Take scoped delivery — implementation, migration, support desks, or ops — under ELSxGlobal statements of work. Incentives pay only on accepted work.',
    youBring: [
      'Named leads, a security contact, and jurisdiction tax identity',
      'Acceptance of our customer confidentiality and data-handling rules',
      'Delivery inside the SLA window in the statement of work',
    ],
    weProvide: [
      'Scoped work, acceptance criteria, and a single orchestration owner',
      'Incentive (margin or referral) defined in the SOW, not a blanket public rate',
      'Co-brand or white-label only when the SOW allows it',
    ],
    commercial:
      'Incentives accrue after acceptance, not on introduction alone. Non-accepted work does not earn incentive.',
    sla: 'Response and restore targets are per SOW. Platform incidents follow VaultHost terms. Partner delay is not a platform credit.',
    orchestration:
      'Work items sit on the same control plane as fulfillment and support. Autonomous assistants may draft steps. A human partner remains accountable for customer-facing delivery.',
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
