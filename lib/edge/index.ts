export type { EdgePolicyStatus, CdnPolicyInput, WafPolicyInput } from '@/lib/edge/types';
export { createCdnPolicy, listCdnPolicies } from '@/lib/edge/cdn/policies';
export { createWafPolicy, listWafPolicies } from '@/lib/edge/waf/policies';
