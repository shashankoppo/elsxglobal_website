/** Tier-1 writes that AGENTS.md treats as auto-approved + audit-logged. */
const TIER1_AUTO_EXECUTE = new Set([
  'platform:create_ticket',
  'platform:create_lead',
  'platform:upsert_memory',
]);

export function isTier1AutoExecute(targetService: string, actionVerb: string): boolean {
  return TIER1_AUTO_EXECUTE.has(`${targetService}:${actionVerb}`);
}
