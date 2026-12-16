import { CONTACT } from '@/lib/contact'

export type OfficeLocation = {
  id: string
  city: string
  region: string
  country: string
  /** Public location line — area-level when street not published. */
  addressLines: string[]
  focus: string
  services: string[]
  industries: string[]
  phones: string[]
  email: string
  visitPolicy: string
  timezone: string
}

/**
 * Complete office registry for marketing pages.
 * Contact channels always from lib/contact.ts — never invent local numbers.
 */
export const OFFICE_REGISTRY: Record<string, OfficeLocation> = {
  mumbai: {
    id: 'mumbai',
    city: 'Mumbai',
    region: 'Maharashtra',
    country: 'India',
    addressLines: [
      `${CONTACT.company.legal}`,
      'Bandra-Kurla / Lower Parel corridor',
      'Mumbai, Maharashtra, India',
    ],
    focus: 'BFSI, fintech, and enterprise delivery for India’s financial capital',
    services: [
      'Fintech application delivery',
      'BFSI digital transformation',
      'E-commerce platforms',
      'Payment systems integration',
      'Security & compliance engineering',
      'Data analytics platforms',
    ],
    industries: ['Private banking', 'Investment firms', 'Retail e-commerce', 'Insurance tech'],
    phones: [CONTACT.phone.primary, CONTACT.phone.secondary],
    email: CONTACT.email.general,
    visitPolicy:
      'Client meetings by appointment. Confirm the working floor with support before you travel.',
    timezone: 'Asia/Kolkata',
  },
  pune: {
    id: 'pune',
    city: 'Pune',
    region: 'Maharashtra',
    country: 'India',
    addressLines: [
      `${CONTACT.company.legal}`,
      'Hinjawadi / Baner engineering corridor',
      'Pune, Maharashtra, India',
    ],
    focus: 'Product engineering and VaultHost platform delivery',
    services: [
      'Cloud & hosting engineering',
      'Full-stack product teams',
      'DevOps & SRE',
      'QA automation',
    ],
    industries: ['SaaS', 'IT services', 'Manufacturing tech'],
    phones: [CONTACT.phone.primary, CONTACT.phone.secondary],
    email: CONTACT.email.general,
    visitPolicy: 'Engineering hub — visits by appointment via support.',
    timezone: 'Asia/Kolkata',
  },
  bangalore: {
    id: 'bangalore',
    city: 'Bengaluru',
    region: 'Karnataka',
    country: 'India',
    addressLines: [
      `${CONTACT.company.legal}`,
      'Koramangala / Outer Ring Road corridor',
      'Bengaluru, Karnataka, India',
    ],
    focus: 'Product, cloud, and enterprise integrations',
    services: ['Cloud architecture', 'API platforms', 'Mobile & web delivery', 'Integrations'],
    industries: ['Startups', 'Enterprise IT', 'Healthtech'],
    phones: [CONTACT.phone.primary, CONTACT.phone.secondary],
    email: CONTACT.email.general,
    visitPolicy: 'Meetings by appointment. Contact support to schedule.',
    timezone: 'Asia/Kolkata',
  },
  gurgaon: {
    id: 'gurgaon',
    city: 'Gurugram',
    region: 'Haryana',
    country: 'India',
    addressLines: [
      `${CONTACT.company.legal}`,
      'Cyber City / Golf Course Road corridor',
      'Gurugram, Haryana, India',
    ],
    focus: 'North India enterprise & government-adjacent delivery',
    services: ['Enterprise consulting', 'Digital transformation', 'Secure hosting', 'Support'],
    industries: ['Enterprise', 'Public sector adjacent', 'Logistics'],
    phones: [CONTACT.phone.primary, CONTACT.phone.secondary],
    email: CONTACT.email.general,
    visitPolicy: 'Client meetings by appointment via support or WhatsApp.',
    timezone: 'Asia/Kolkata',
  },
  dubai: {
    id: 'dubai',
    city: 'Dubai',
    region: 'Dubai',
    country: 'United Arab Emirates',
    addressLines: [
      `${CONTACT.company.legal}`,
      'Dubai Internet City / Knowledge Park corridor',
      'Dubai, United Arab Emirates',
    ],
    focus: 'MEA gateway for GCC digital programmes',
    services: [
      'Fintech & Islamic finance tech',
      'E-commerce platforms',
      'Government digital programmes',
      'Localization & regional support',
    ],
    industries: ['Government & public sector', 'Retail groups', 'Islamic banking', 'Aviation tech'],
    phones: [CONTACT.phone.primary, CONTACT.phone.secondary],
    email: CONTACT.email.general,
    visitPolicy:
      'International meetings by appointment. Use India support lines or email — no separate UAE DID is published.',
    timezone: 'Asia/Dubai',
  },
  singapore: {
    id: 'singapore',
    city: 'Singapore',
    region: 'Singapore',
    country: 'Singapore',
    addressLines: [
      `${CONTACT.company.legal}`,
      'APAC partner / advisory coverage',
      'Singapore',
    ],
    focus: 'APAC gateway for regional programmes (advisory — not a live DC PoP)',
    services: [
      'Regional partner coordination',
      'Enterprise cloud advisory',
      'Localization & support routing to India engineering',
    ],
    industries: ['Regional HQ', 'Fintech', 'Logistics'],
    phones: [CONTACT.phone.primary, CONTACT.phone.secondary],
    email: CONTACT.email.general,
    visitPolicy:
      'Meetings by appointment. No separate Singapore DID — use India support or email.',
    timezone: 'Asia/Singapore',
  },
}

export function getOffice(id: string): OfficeLocation | undefined {
  return OFFICE_REGISTRY[id]
}

export function listOffices(): OfficeLocation[] {
  return Object.values(OFFICE_REGISTRY)
}
