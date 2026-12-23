export type EdgePolicyStatus = 'draft' | 'provisioning' | 'active' | 'failed' | 'disabled';

export interface CdnPolicyInput {
  userId: string;
  orgId?: string | null;
  name: string;
  domain?: string | null;
  originUrl?: string | null;
  cacheTtlSeconds?: number;
}

export interface WafPolicyInput {
  userId: string;
  orgId?: string | null;
  name: string;
  mode?: 'detect' | 'block';
  ruleset?: string;
  targetDomain?: string | null;
}
