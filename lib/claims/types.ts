/**
 * Truth-in-Claims Type Definitions (ADR-006)
 * Statuses are operational — no "attested / founder-attested" gate.
 */

export type ClaimStatus =
  | 'verified'
  | 'estimated'
  | 'target'
  | 'roadmap'
  | 'retired'

export interface Claim {
  id: string
  value: string | number
  unit?: string
  label: string
  description: string
  status: ClaimStatus
  owner: string
  asOf: string
  reviewBy: string
  sourceUrl?: string
  definition?: string
  notes?: string
}

export interface CompetitorClaim extends Claim {
  competitor: string
  retrievedAt: string
  sourceUrl: string
}
