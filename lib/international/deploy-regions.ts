/**
 * Deploy / provision region catalog — honesty over marketing.
 * Only India regions are GA for fulfillment today.
 */

export type DeployRegionStatus = 'ga' | 'roadmap' | 'advisory';

export type DeployRegion = {
  id: string;
  label: string;
  country: string;
  status: DeployRegionStatus;
  description: string;
  timezone: string;
};

export const DEPLOY_REGIONS: DeployRegion[] = [
  {
    id: 'pune',
    label: 'Pune, India',
    country: 'IN',
    status: 'ga',
    description: 'Primary engineering & compute region',
    timezone: 'Asia/Kolkata',
  },
  {
    id: 'mumbai',
    label: 'Mumbai, India',
    country: 'IN',
    status: 'ga',
    description: 'Western India metro region',
    timezone: 'Asia/Kolkata',
  },
  {
    id: 'delhi',
    label: 'Delhi NCR, India',
    country: 'IN',
    status: 'ga',
    description: 'North India metro region',
    timezone: 'Asia/Kolkata',
  },
  {
    id: 'dubai',
    label: 'Dubai, UAE',
    country: 'AE',
    status: 'advisory',
    description: 'MEA advisory / partner delivery — not a live hypervisor PoP',
    timezone: 'Asia/Dubai',
  },
  {
    id: 'singapore',
    label: 'Singapore',
    country: 'SG',
    status: 'roadmap',
    description: 'APAC edge roadmap — not available for self-serve provision yet',
    timezone: 'Asia/Singapore',
  },
  {
    id: 'eindhoven',
    label: 'Eindhoven, EU',
    country: 'NL',
    status: 'roadmap',
    description: 'EU region roadmap — quote-only until nodes are live',
    timezone: 'Europe/Amsterdam',
  },
  {
    id: 'chicago',
    label: 'Chicago, USA',
    country: 'US',
    status: 'roadmap',
    description: 'US region roadmap — quote-only until nodes are live',
    timezone: 'America/Chicago',
  },
];

export function listGaDeployRegions(): DeployRegion[] {
  return DEPLOY_REGIONS.filter((r) => r.status === 'ga');
}

export function getDeployRegion(id: string): DeployRegion | undefined {
  return DEPLOY_REGIONS.find((r) => r.id === id);
}

/** Checkout may select GA regions freely; roadmap/advisory need staff quote. */
export function isSelfServeDeployRegion(id: string): boolean {
  const r = getDeployRegion(id);
  return Boolean(r && r.status === 'ga');
}
