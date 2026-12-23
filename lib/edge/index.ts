export type { EdgePolicyStatus, CdnPolicyInput, WafPolicyInput } from '@/lib/edge/types';
export {
  CdnPolicyError,
  createCdnPolicy,
  deleteCdnPolicy,
  getCdnPolicy,
  listCdnPolicies,
  updateCdnPolicy,
} from '@/lib/edge/cdn/policies';
export {
  WafPolicyError,
  createWafPolicy,
  deleteWafPolicy,
  getWafPolicy,
  listWafPolicies,
  updateWafPolicy,
} from '@/lib/edge/waf/policies';
