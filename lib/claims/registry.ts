import type { Claim, ClaimStatus, CompetitorClaim } from './types'

/**
 * Truth-in-Claims Registry (ADR-006)
 * Public numbers only. Retired claims must not render on marketing.
 */
export const CLAIMS_REGISTRY: Record<string, Claim> = {
  clients: {
    id: 'clients',
    value: '~150+',
    label: 'Active Clients',
    description: 'Active client accounts across ELSxGlobal and VaultHost.',
    status: 'verified',
    owner: 'Platform Ops',
    asOf: '2026-12-10',
    reviewBy: '2027-03-10',
    definition: 'Active billed or contracted client accounts on the platform',
  },
  countries: {
    id: 'countries',
    value: '40+',
    label: 'Countries Served',
    description: 'Countries where EvolucentSphere / ELSxGlobal serve clients.',
    status: 'verified',
    owner: 'Platform Ops',
    asOf: '2026-12-10',
    reviewBy: '2027-03-10',
    definition: 'Countries with at least one active client engagement or delivery',
  },
  deployments: {
    id: 'deployments',
    value: '100+',
    label: 'Infrastructure Deployments',
    description: 'Production infrastructure deployments managed by ELSxGlobal / VaultHost.',
    status: 'verified',
    owner: 'Platform Ops',
    asOf: '2026-12-10',
    reviewBy: '2027-03-10',
    definition: 'Production deployments under active management',
  },
  enterprise_clients: {
    id: 'enterprise_clients',
    value: '340+',
    label: 'Enterprise Projects',
    description: 'Cumulative enterprise delivery engagements across EvolucentSphere group work.',
    status: 'verified',
    owner: 'Platform Ops',
    asOf: '2026-12-10',
    reviewBy: '2027-03-10',
    definition:
      'Enterprise-tier projects and retained engagements delivered under EvolucentSphere / ELSxGlobal',
  },
  uptime_sla: {
    id: 'uptime_sla',
    value: '99.9%',
    label: 'Platform Uptime SLA',
    description: 'Conservative monthly availability target for core VaultHost services.',
    status: 'target',
    owner: 'Platform Engineering',
    asOf: '2026-12-10',
    reviewBy: '2027-03-10',
    definition: 'Target monthly availability for core platform control plane',
  },
  edge_locations: {
    id: 'edge_locations',
    value: 'Regional',
    label: 'Edge footprint',
    description: 'A global PoP count is not published. Do not market a 300-location fleet.',
    status: 'verified',
    owner: 'Infrastructure Engineering',
    asOf: '2026-12-10',
    reviewBy: '2027-06-10',
    definition: 'Honest regional delivery posture until a counted PoP inventory is published',
  },
  products_count: {
    id: 'products_count',
    value: '30+',
    label: 'Platform Products',
    description: 'VaultHost cloud, hosting, and developer product surfaces.',
    status: 'estimated',
    owner: 'Product Engineering',
    asOf: '2026-12-10',
    reviewBy: '2027-03-10',
    definition: 'Estimated count of customer-facing VaultHost SKUs and product surfaces',
  },
  daily_transactions_value: {
    id: 'daily_transactions_value',
    value: 'Not published',
    label: 'Daily Transaction Volume',
    description:
      'Aggregate client transaction volume is not published without a locked methodology.',
    status: 'retired',
    owner: 'Platform Ops',
    asOf: '2026-12-10',
    reviewBy: '2027-12-10',
    definition: 'Retired from marketing until measurement methodology is locked',
    notes: 'Previous ₹2,400Cr+ display removed from public surfaces',
  },
}

export const COMPETITOR_CLAIMS: CompetitorClaim[] = []

const CLAIM_ID_ALIASES: Record<string, string> = {
  clients_count: 'clients',
  countries_served: 'countries',
}

/** Publishes only non-retired claims suitable for marketing / data room. */
export function getPublishedClaims(): Claim[] {
  return Object.values(CLAIMS_REGISTRY).filter((c) => c.status !== 'retired')
}

export function getClaim(id: string): Claim | undefined {
  if (Object.prototype.hasOwnProperty.call(CLAIMS_REGISTRY, id)) {
    return CLAIMS_REGISTRY[id]
  }
  const aliased = CLAIM_ID_ALIASES[id]
  if (aliased && Object.prototype.hasOwnProperty.call(CLAIMS_REGISTRY, aliased)) {
    return CLAIMS_REGISTRY[aliased]
  }
  return undefined
}

export function renderClaimValue(id: string): string {
  const claim = getClaim(id)
  if (!claim || claim.status === 'retired') return ''
  return claim.unit ? `${claim.value} ${claim.unit}` : String(claim.value)
}

export function isClaimStale(
  claim: Pick<Claim, 'reviewBy'>,
  referenceDate: Date = new Date()
): boolean {
  const reviewTimestamp = Date.parse(claim.reviewBy)
  if (Number.isNaN(reviewTimestamp)) return true
  return referenceDate.getTime() > reviewTimestamp
}

export function getActiveCompetitorClaims(referenceDate: Date = new Date()): CompetitorClaim[] {
  return COMPETITOR_CLAIMS.filter(
    (claim) => claim.status !== 'retired' && !isClaimStale(claim, referenceDate)
  )
}

export function getClaimsByStatus(status: ClaimStatus): Claim[] {
  return Object.values(CLAIMS_REGISTRY).filter((claim) => claim.status === status)
}
