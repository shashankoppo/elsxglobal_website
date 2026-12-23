/**
 * @module lib/platform/index.ts
 *
 * Platform Layer — Public API
 * ════════════════════════════
 *
 * This is the single entry point for all platform-layer utilities.
 * Import from here, not from individual files, to avoid deep imports.
 *
 * @example
 * import { logger, flags, breakers, getPlan, isEnabled } from '@/lib/platform'
 */

// Structured Logging
export {
  logger,
  requestLogger,
  logPaymentEvent,
  type Logger,
  type LogFields,
} from './logger';

// Feature Flags
export {
  flags,
  isEnabled,
  isEnabledSync,
  FLAG_DEFAULTS,
  type FlagContext,
} from './feature-flags';

// Circuit Breakers
export {
  CircuitBreaker,
  CircuitOpenError,
  breakers,
  getAllBreakerStatus,
  type CircuitState,
} from './circuit-breaker';

// Plan Registry — Single Source of Truth for all VaultHost plans
export {
  PLAN_REGISTRY,
  PLAN_MAP,
  CORE_HOSTING_PLANS,
  getPlan,
  getActivePlans,
  validatePlanForOrder,
  isBetaPurchasablePlan,
  paiseToRupees,
  rupeesToPaise,
  planToLegacyShape,
  type PlanDefinition,
  type PlanTier,
  type PlanCategory,
  type PlanMaturity,
  type BillingCycle,
} from './plan-registry';

// Orchestration catalog — MCP + HTTP sync surface
export {
  buildOrchestrationCatalog,
  API_CAPABILITIES,
  type OrchestrationCatalog,
  type ApiCapability,
} from './orchestration-catalog';
