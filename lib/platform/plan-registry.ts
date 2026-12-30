/**
 * @module lib/platform/plan-registry.ts
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * VAULTHOST PLAN REGISTRY — Single Source of Truth
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * Plans were previously defined in THREE places that could silently drift:
 *   1. lib/data/all-plans.ts         ← TypeScript catalog (frontend/checkout)
 *   2. supabase/migrations/*.sql     ← DB INSERT statements
 *   3. app/api/admin/route.ts        ← Hardcoded plan fetcher
 *
 * This file is the SINGLE authority. Everything else derives from it.
 *
 * HOW IT WORKS
 * ------------
 * 1. REGISTRY defines every plan as a typed PlanDefinition object.
 *    All prices are integers in Indian Paise (1 INR = 100 paise).
 *    This eliminates floating-point billing bugs.
 *
 * 2. tools/sync-plans.mjs reads this registry and:
 *    - Generates supabase/migrations/YYYYMMDDHHMMSS_sync_plans.sql
 *    - Validates the running DB matches the registry
 *    - Exits non-zero if drift is detected (CI enforces this)
 *
 * 3. All TypeScript code imports plan data from here, not from
 *    lib/data/all-plans.ts (which re-exports from here for compatibility).
 *
 * HOW TO ADD A PLAN
 * -----------------
 *   1. Add a PlanDefinition to PLAN_REGISTRY below.
 *   2. Run: node tools/sync-plans.mjs --write
 *      This generates a new timestamped migration.
 *   3. git add + commit + push → auto-deployed.
 *   That's it. No SQL to write. No DB migration to hand-craft.
 *
 * HOW TO CHANGE A PRICE
 * ---------------------
 *   1. Edit price_monthly_paise or price_annual_paise in PLAN_REGISTRY.
 *   2. Run: node tools/sync-plans.mjs --write
 *   3. Commit + push.
 *
 * HOW TO DEACTIVATE A PLAN (not delete — preserve order history)
 *   1. Set is_active: false in PLAN_REGISTRY.
 *   2. Run: node tools/sync-plans.mjs --write
 *   3. Commit + push.
 *
 * PRICE REPRESENTATION
 * --------------------
 * All prices stored in PAISE (integer). Converts:
 *   price_monthly_paise: 148000  →  ₹1,480/month
 *   price_annual_paise:  122800  →  ₹1,228/month (billed annually)
 *
 * Use priceToPaise() and paiseToRupees() helpers for all conversions.
 * NEVER store rupees as floats (1480.00). Database column type: INTEGER.
 *
 * MATURITY LEVELS
 * ---------------
 *   ga       — Generally Available. Full SLA. Can be ordered.
 *   beta     — Feature-complete, some rough edges. Limited support SLA.
 *   alpha    — Early access. No SLA. Invite only.
 *   roadmap  — Not yet available. Shown as "Coming Soon".
 *
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { DOMAIN_PRICING } from '@/lib/data/cloud-pricing';

// ─── Types ───────────────────────────────────────────────────────────────────

export type PlanTier =
  | 'free' | 'nano' | 'starter' | 'standard' | 'pro'
  | 'elite' | 'enterprise' | 'custom' | 'business' | 'domain';

export type PlanCategory =
  | 'shared_hosting' | 'vps' | 'cloud_vps' | 'wordpress' | 'dedicated'
  | 'reseller' | 'email_hosting' | 'website_builder'
  | 'edge_compute' | 'object_storage' | 'ai_services' | 'analytics'
  | 'containers' | 'managed_db' | 'dns' | 'tunnels' | 'pages'
  | 'kv_store' | 'queues' | 'cloud_vpn' | 'retainer' | 'backup' | 'domains'
  | 'cdn' | 'waf' | 'marketplace' | 'privacy' | 'ssl' | 'ddos' | 'static_ip';

export type PlanMaturity = 'ga' | 'beta' | 'alpha' | 'roadmap';

export type BillingCycle = 'monthly' | 'annual' | 'semi_annual';

/** All prices are in PAISE (integer). 1 INR = 100 paise. Never use floats. */
export interface PlanDefinition {
  /**
   * Slug — URL-safe, lowercase, hyphenated. Globally unique. Immutable once
   * orders exist against it. Treat like a database primary key slug.
   */
  id: string;

  /** Display name shown to customers. Can be changed freely. */
  name: string;

  /** Product tier level (affects styling and sort order). */
  tier: PlanTier;

  /** Product category groups plans in the catalog and DB. */
  category: PlanCategory;

  /**
   * Monthly price in PAISE (integer). Zero = free plan.
   * Example: ₹1,480/mo → 148000
   */
  price_monthly_paise: number;

  /**
   * Effective monthly price when billed annually, in PAISE.
   * Zero on free plans. Must be <= price_monthly_paise.
   * Example: ₹1,228/mo (billed ₹14,736/year) → 122800
   */
  price_annual_paise: number;

  /** Feature bullet points shown on pricing cards. Max 8. */
  features: string[];

  /** One-line description for pricing cards and email receipts. */
  short_description: string;

  /** Whether this plan is purchasable right now. Default: true. */
  is_active?: boolean;

  /** Whether this plan shows the "Most Popular" badge. Only one per category. */
  is_popular?: boolean;

  /** Sort order within its category (ascending). */
  sort_order?: number;

  /**
   * Maturity level. Controls visibility of "BETA"/"COMING SOON" badge.
   * Default: 'ga'. Plans with 'roadmap' maturity are shown but not purchasable.
   */
  maturity?: PlanMaturity;

  /**
   * Which billing cycles are available for purchase.
   * Default: ['monthly', 'annual']
   */
  available_billing_cycles?: BillingCycle[];

  /**
   * Maximum instances per user. null = unlimited.
   * Enforced by checkout API before creating an order.
   */
  max_per_user?: number | null;

  /** Internal notes visible to admins only. Never shown to customers. */
  admin_notes?: string;

  /** Included engineering hours for retainer SKUs (burned via retainer_hour_ledger). */
  retainer_hours_monthly?: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Convert paise integer to rupees string with ₹ symbol. */
export function paiseToRupees(paise: number): string {
  if (paise === 0) return '₹0';
  return `₹${(paise / 100).toLocaleString('en-IN')}`;
}

/** Convert rupee amount to paise integer (safe, no float). */
export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/** Get the Plan interface shape used by legacy code (all-plans.ts compat). */
export function planToLegacyShape(p: PlanDefinition): {
  id: string; name: string; tier: string;
  price_monthly: number; price_annual: number;
  features: string[]; short_description: string;
} {
  return {
    id: p.id,
    name: p.name,
    tier: p.tier,
    // Legacy code expects prices in RUPEES (not paise). Divide by 100.
    price_monthly: p.price_monthly_paise / 100,
    price_annual:  p.price_annual_paise  / 100,
    features: p.features,
    short_description: p.short_description,
  };
}

/** Unit rates for custom-compute, in PAISE. Checkout prices from these rates. */
export const CUSTOM_COMPUTE_RATES_PAISE = {
  vcpu: 148_800,
  ramGb: 21_100,
  storageGb: 670,
} as const;

/** Floor monthly price for the custom-compute catalog row (1 vCPU, 1 GB RAM, 10 GB disk). */
export function customComputeFloorMonthlyPaise(): number {
  return (
    CUSTOM_COMPUTE_RATES_PAISE.vcpu +
    CUSTOM_COMPUTE_RATES_PAISE.ramGb +
    10 * CUSTOM_COMPUTE_RATES_PAISE.storageGb
  );
}

/** Look up a plan by ID. Returns undefined if not found. `custom` aliases `custom-compute`. */
export function getPlan(id: string): PlanDefinition | undefined {
  const resolved = id === 'custom' ? 'custom-compute' : id;
  return PLAN_REGISTRY.find(p => p.id === resolved);
}

/** Get all active, purchasable plans, optionally filtered by category. */
export function getActivePlans(category?: PlanCategory): PlanDefinition[] {
  return PLAN_REGISTRY.filter(p =>
    p.is_active !== false &&
    p.maturity !== 'roadmap' &&
    (category === undefined || p.category === category)
  );
}

/** Beta/alpha SKUs may be purchased only after the buyer acknowledges scope. */
export function isBetaPurchasablePlan(planId: string): boolean {
  const plan = getPlan(planId);
  if (!plan || plan.is_active === false) return false;
  return plan.maturity === 'beta' || plan.maturity === 'alpha';
}

/** Validate a plan ID and billing cycle before creating an order. */
export function validatePlanForOrder(
  planId: string,
  billingCycle: BillingCycle
): { valid: boolean; error?: string } {
  const plan = getPlan(planId);
  if (!plan) return { valid: false, error: `Unknown plan: ${planId}` };
  if (plan.is_active === false) return { valid: false, error: `Plan ${planId} is not active` };
  if (plan.maturity === 'roadmap') return { valid: false, error: `Plan ${planId} is not yet available` };
  // Premium positioning: no free edge/DNS/tunnel/storage SKUs for purchase.
  if ((plan.price_monthly_paise ?? 0) <= 0 && (plan.price_annual_paise ?? 0) <= 0) {
    return { valid: false, error: `Plan ${planId} is not purchasable` };
  }
  const cycles = plan.available_billing_cycles ?? ['monthly', 'annual'];
  if (!cycles.includes(billingCycle)) {
    return { valid: false, error: `Billing cycle ${billingCycle} not available for plan ${planId}` };
  }
  return { valid: true };
}

// ─── Registry ─────────────────────────────────────────────────────────────────
//
// THE MASTER LIST OF ALL PLANS.
//
// Rules:
//   - IDs are immutable once an order references them. Add a suffix if renaming.
//   - Prices in PAISE (integer). No floats. No rupees.
//   - Sort plans within a category by sort_order ascending.
//   - Only one plan per category with is_popular: true.
//   - Admin notes are NEVER shown to customers.

const CORE_PLAN_REGISTRY: PlanDefinition[] = [

  // ═══════════════════════════════════════════════════════════════════════════
  // SHARED HOSTING — website/storage/bandwidth figures are catalog labels.
  // Certificates, mail, domains, and daily backups are not bundled SKUs.
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'shared-starter',
    name: 'Starter',
    tier: 'starter',
    category: 'shared_hosting',
    price_monthly_paise: 9900,
    price_annual_paise:  7900,
    features: [
      '1 website catalog label',
      '5 GB SSD catalog label',
      '10 GB bandwidth catalog label',
      'Certificate requested after hostname',
      'Mailboxes are a separate email SKU',
      'Portal desk after credentials',
    ],
    short_description: 'Shared website SKU. Staff deliver credentials after INR+GST checkout.',
    is_active: true,
    is_popular: false,
    sort_order: 10,
    maturity: 'ga',
  },
  {
    id: 'shared-business',
    name: 'Business',
    tier: 'standard',
    category: 'shared_hosting',
    price_monthly_paise: 19900,
    price_annual_paise:  15900,
    features: [
      '5 websites catalog label',
      '30 GB SSD catalog label',
      'Bandwidth catalog label',
      'Certificate requested after hostname',
      'Daily backups are a separate SKU',
      'Portal desk after credentials',
    ],
    short_description: 'Shared website SKU for more catalog sites. Staff fulfillment until a node is assigned.',
    is_active: true,
    is_popular: true,
    sort_order: 20,
    maturity: 'ga',
  },
  {
    id: 'shared-pro',
    name: 'Pro',
    tier: 'pro',
    category: 'shared_hosting',
    price_monthly_paise: 39900,
    price_annual_paise:  31900,
    features: [
      'Website catalog label',
      '100 GB SSD catalog label',
      'Bandwidth catalog label',
      'Certificate requested after hostname',
      'Mailboxes are a separate email SKU',
      'Portal desk after credentials',
    ],
    short_description: 'Shared website SKU with a larger catalog disk label. Domains and mail stay separate.',
    is_active: true,
    is_popular: false,
    sort_order: 30,
    maturity: 'ga',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // VPS — catalog sizes. CPU generation, DDoS, and live snapshots are not claimed.
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'vps-nano',
    name: 'VPS Nano',
    tier: 'nano',
    category: 'vps',
    price_monthly_paise: 148000,
    price_annual_paise:  122800,
    features: ['1 vCPU', '2 GB RAM', '40 GB NVMe Storage', '1 TB Bandwidth', 'Static IPv4 is an add-on', 'Portal desk after credentials'],
    short_description: 'Entry VPS catalog size. INR+GST checkout. Staff deliver credentials until a node adapter is assigned.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'vps-standard',
    name: 'VPS Standard',
    tier: 'standard',
    category: 'vps',
    price_monthly_paise: 296000,
    price_annual_paise:  245600,
    features: ['2 vCPU', '4 GB RAM', '80 GB NVMe Storage', '3 TB Bandwidth', 'Static IPv4 is an add-on', 'Portal desk after credentials'],
    short_description: 'Balanced VPS catalog size for apps and APIs. Daily backups are a separate SKU.',
    is_active: true, is_popular: true, sort_order: 20, maturity: 'ga',
  },
  {
    id: 'vps-pro',
    name: 'VPS Pro',
    tier: 'pro',
    category: 'vps',
    price_monthly_paise: 585000,
    price_annual_paise:  485500,
    features: ['4 vCPU', '8 GB RAM', '160 GB NVMe Storage', '6 TB Bandwidth', 'Static IPv4 is an add-on', 'Portal desk after credentials'],
    short_description: 'Larger VPS catalog size for databases and busy sites. No DDoS SKU on this plan.',
    is_active: true, is_popular: false, sort_order: 30, maturity: 'ga',
  },
  {
    id: 'vps-elite',
    name: 'VPS Elite',
    tier: 'elite',
    category: 'vps',
    price_monthly_paise: 1170000,
    price_annual_paise:  971100,
    features: ['8 vCPU', '16 GB RAM', '320 GB NVMe Storage', '10 TB Bandwidth', 'Static IPv4 is an add-on', 'Local engineering support'],
    short_description: 'Largest published VPS catalog size. Support is local engineering, not a 24/7 clock.',
    is_active: true, is_popular: false, sort_order: 40, maturity: 'ga',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // EDGE COMPUTE (Workers) — no free tier (aligned with paid Cloudflare/AWS edge)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'workers-free',
    name: 'Workers Free (Retired)',
    tier: 'free',
    category: 'edge_compute',
    price_monthly_paise: 0,
    price_annual_paise:  0,
    features: ['Retired — use Workers Starter'],
    short_description: 'Retired free SKU. Preserved for order history only.',
    is_active: false, is_popular: false, sort_order: 5, maturity: 'ga',
    available_billing_cycles: ['monthly'],
    max_per_user: 1,
  },
  {
    id: 'workers-starter',
    name: 'Workers Starter',
    tier: 'starter',
    category: 'edge_compute',
    price_monthly_paise: 49900,
    price_annual_paise:  41900,
    features: ['Worker inventory', 'Stored source and route', 'Paid plan required', 'Runtime reported on the desk', 'Email support'],
    short_description: 'Paid worker inventory for production pilots. Runtime is reported on the desk.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'workers-pro',
    name: 'Workers Pro',
    tier: 'pro',
    category: 'edge_compute',
    price_monthly_paise: 69900,
    price_annual_paise:  55900,
    features: ['More worker records', 'Stored source and route', 'Inventory suspend and resume', 'Runtime reported on the desk', 'Priority support'],
    short_description: 'Worker inventory for growing teams. A global isolate fleet is not claimed.',
    is_active: true, is_popular: true, sort_order: 20, maturity: 'ga',
  },
  {
    id: 'workers-business',
    name: 'Workers Business',
    tier: 'business',
    category: 'edge_compute',
    price_monthly_paise: 249900,
    price_annual_paise:  199900,
    features: ['Larger worker inventory', 'Stored source and route', 'Runtime reported on the desk', '99.9% SLA target (claims registry)', 'Local engineering support'],
    short_description: 'Worker inventory with local engineering support (SLA target per claims registry).',
    is_active: true, is_popular: false, sort_order: 30, maturity: 'ga',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // OBJECT STORAGE — no free tier
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'storage-free',
    name: 'Storage Free (Retired)',
    tier: 'free',
    category: 'object_storage',
    price_monthly_paise: 0,
    price_annual_paise:  0,
    features: ['Retired — use Storage Starter'],
    short_description: 'Retired free SKU. Preserved for order history only.',
    is_active: false, is_popular: false, sort_order: 5, maturity: 'ga',
    available_billing_cycles: ['monthly'], max_per_user: 1,
  },
  {
    id: 'storage-starter',
    name: 'Storage Starter',
    tier: 'starter',
    category: 'object_storage',
    price_monthly_paise: 29900,
    price_annual_paise:  24900,
    features: ['25 GB quota label', 'Account-scoped buckets', 'Portal upload and download', 'Region names are inventory labels', 'Email support'],
    short_description: 'Paid account storage on this deployment for production starters.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'storage-pro',
    name: 'Storage Pro',
    tier: 'pro',
    category: 'object_storage',
    price_monthly_paise: 49900,
    price_annual_paise:  39900,
    features: ['100 GB quota label', 'Account-scoped buckets', 'Portal upload and download', 'Adapter status on the desk', 'Priority support'],
    short_description: 'Production account storage on this deployment.',
    is_active: true, is_popular: true, sort_order: 20, maturity: 'ga',
  },
  {
    id: 'storage-business',
    name: 'Storage Business',
    tier: 'business',
    category: 'object_storage',
    price_monthly_paise: 199900,
    price_annual_paise:  159900,
    features: ['1 TB quota label', 'Account-scoped buckets', 'Portal upload and download', 'Region names are inventory labels', 'Priority support'],
    short_description: 'Larger account storage quota on this deployment.',
    is_active: true, is_popular: false, sort_order: 30, maturity: 'ga',
  },
  {
    id: 'storage-license-starter',
    name: 'VaultStorage License Starter',
    tier: 'starter',
    category: 'object_storage',
    price_monthly_paise: 149900,
    price_annual_paise:  127400,
    features: ['Licensed bucket console', 'Portal upload and download', 'S3 keys only when adapter is live', 'INR + GST invoice', 'India support'],
    short_description: 'Licensed VaultStorage. Live S3 keys require a healthy object-store adapter.',
    is_active: true, is_popular: false, sort_order: 31, maturity: 'ga',
  },
  {
    id: 'storage-license-pro',
    name: 'VaultStorage License Pro',
    tier: 'pro',
    category: 'object_storage',
    price_monthly_paise: 399900,
    price_annual_paise:  339900,
    features: ['More licensed buckets', 'Portal upload and download', 'Adapter status on the desk', 'Priority support', 'Metered storage'],
    short_description: 'Licensed VaultStorage with a higher bucket seat cap.',
    is_active: true, is_popular: true, sort_order: 32, maturity: 'ga',
  },
  {
    id: 'storage-license-business',
    name: 'VaultStorage License Business',
    tier: 'business',
    category: 'object_storage',
    price_monthly_paise: 999900,
    price_annual_paise:  849900,
    features: ['Business bucket seats', 'Dedicated instance option', 'White-label', 'Priority support', 'Metered storage'],
    short_description: 'Licensed VaultStorage for larger account estates.',
    is_active: true, is_popular: false, sort_order: 33, maturity: 'ga',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MANAGED DATABASE
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'db-starter',
    name: 'Managed DB Starter',
    tier: 'starter',
    category: 'managed_db',
    price_monthly_paise: 99900,
    price_annual_paise:  79900,
    features: ['Catalog: 1 vCPU / 2 GB RAM labels', '20 GB storage label', 'PostgreSQL 17 or MySQL 8 request', 'Pending until a host is recorded', 'Connection fields after assignment', 'Email support'],
    short_description: 'Account inventory for a PostgreSQL or MySQL instance request.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'db-pro',
    name: 'Managed DB Pro',
    tier: 'pro',
    category: 'managed_db',
    price_monthly_paise: 299900,
    price_annual_paise:  239900,
    features: ['Catalog: 2 vCPU / 8 GB RAM labels', '100 GB storage label', 'PostgreSQL 17 or MySQL 8 request', 'Host, port, and database name after assignment', 'Password is not returned by the desk', 'Priority support'],
    short_description: 'Larger catalog size for a production database inventory record.',
    is_active: true, is_popular: true, sort_order: 20, maturity: 'ga',
  },
  {
    id: 'db-enterprise',
    name: 'Managed DB Enterprise',
    tier: 'enterprise',
    category: 'managed_db',
    price_monthly_paise: 799900,
    price_annual_paise:  639900,
    features: ['Catalog: 8 vCPU / 32 GB RAM labels', '500 GB storage label', 'PostgreSQL 17 or MySQL 8 request', 'Inventory region labels', 'SELECT after host and credentials are recorded', 'Priority support'],
    short_description: 'Largest catalog size for a managed database inventory record.',
    is_active: true, is_popular: false, sort_order: 30, maturity: 'ga',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CONTAINERS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'containers-starter',
    name: 'VaultContainers Starter',
    tier: 'starter',
    category: 'containers',
    price_monthly_paise: 149900,
    price_annual_paise:  119900,
    features: ['Namespace inventory', 'Workload names and image refs', 'Paid plan required', 'Orchestrator status on the desk', 'Email support'],
    short_description: 'Container namespace inventory for small workloads. A live cluster is not claimed.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'containers-pro',
    name: 'VaultContainers Pro',
    tier: 'pro',
    category: 'containers',
    price_monthly_paise: 499900,
    price_annual_paise:  399900,
    features: ['More namespace records', 'Workload inventory', 'Paid plan required', 'Orchestrator status on the desk', 'Priority support'],
    short_description: 'Multi-namespace container inventory. A live Kubernetes fleet is not claimed.',
    is_active: true, is_popular: true, sort_order: 20, maturity: 'ga',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // TUNNELS — no free tier (ngrok/CF Zero Trust charge for usable tunnels)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'tunnel-free',
    name: 'Tunnel Free (Retired)',
    tier: 'free',
    category: 'tunnels',
    price_monthly_paise: 0,
    price_annual_paise: 0,
    features: ['Retired — use Tunnel Starter'],
    short_description: 'Retired free SKU. Preserved for order history only.',
    is_active: false, is_popular: false, sort_order: 5, maturity: 'ga',
    available_billing_cycles: ['monthly'], max_per_user: 1,
  },
  {
    id: 'tunnel-starter',
    name: 'Tunnel Starter',
    tier: 'starter',
    category: 'tunnels',
    price_monthly_paise: 19900,
    price_annual_paise:  16900,
    features: ['3 TCP/HTTP tunnels', 'VaultTunnel subdomain', '50 GB transfer/mo', '10 Mbps bandwidth', 'Email support'],
    short_description: 'Paid starter tunnels for staging and remote access.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'tunnel-pro',
    name: 'Tunnel Pro',
    tier: 'pro',
    category: 'tunnels',
    price_monthly_paise: 29900,
    price_annual_paise:  23900,
    features: ['10 tunnels (TCP/UDP/HTTP)', 'Custom subdomain', 'Transfer confirmed at fulfillment', 'Bandwidth class confirmed at fulfillment', 'Priority support'],
    short_description: 'Production tunnel inventory. Transfer and bandwidth are confirmed at fulfillment.',
    is_active: true, is_popular: true, sort_order: 20, maturity: 'ga',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // AI GATEWAY — no free tier
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'ai-gateway-free',
    name: 'AI Gateway Free (Retired)',
    tier: 'free',
    category: 'ai_services',
    price_monthly_paise: 0,
    price_annual_paise: 0,
    features: ['Retired — use AI Gateway Starter'],
    short_description: 'Retired free SKU. Preserved for order history only.',
    is_active: false, is_popular: false, sort_order: 5, maturity: 'beta',
    available_billing_cycles: ['monthly'], max_per_user: 1,
  },
  {
    id: 'ai-gateway-starter',
    name: 'AI Gateway Starter',
    tier: 'starter',
    category: 'ai_services',
    price_monthly_paise: 49900,
    price_annual_paise:  41900,
    features: ['Account AI keys', 'Usage records when metered', 'Gateway probe status', 'Playground when operational', 'Email support'],
    short_description: 'Paid AI gateway for production routing and observability.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'beta',
  },
  {
    id: 'ai-gateway-pro',
    name: 'AI Gateway Pro',
    tier: 'pro',
    category: 'ai_services',
    price_monthly_paise: 99900,
    price_annual_paise:  79900,
    features: ['More account AI keys', 'Usage records when metered', 'Gateway probe status', 'Completions after a successful probe', 'Priority support'],
    short_description: 'AI gateway desk with honest runtime status. Cache savings are not claimed.',
    is_active: true, is_popular: true, sort_order: 20, maturity: 'beta',
  },
  {
    id: 'ai-license-starter',
    name: 'VaultAI License Starter',
    tier: 'starter',
    category: 'ai_services',
    price_monthly_paise: 249900,
    price_annual_paise:  212400,
    features: ['Licensed AI keys', 'Playground when runtime answers', 'Metered tokens', 'INR + GST invoice', 'India support'],
    short_description: 'Licensed VaultAI access for a small production desk. Runtime stays probe-gated.',
    is_active: true, is_popular: false, sort_order: 21, maturity: 'beta',
  },
  {
    id: 'ai-license-pro',
    name: 'VaultAI License Pro',
    tier: 'pro',
    category: 'ai_services',
    price_monthly_paise: 749900,
    price_annual_paise:  637400,
    features: ['More licensed keys', 'Streaming completions when runtime answers', 'White-label option', 'Metered tokens', 'Priority support'],
    short_description: 'Licensed VaultAI with streaming when the proxy is live.',
    is_active: true, is_popular: true, sort_order: 22, maturity: 'beta',
  },
  {
    id: 'ai-license-business',
    name: 'VaultAI License Business',
    tier: 'business',
    category: 'ai_services',
    price_monthly_paise: 1999900,
    price_annual_paise:  1699900,
    features: ['Business seat cap', 'Dedicated instance option', 'Streaming', 'White-label', 'Metered tokens'],
    short_description: 'Licensed VaultAI for larger teams with a dedicated instance option.',
    is_active: true, is_popular: false, sort_order: 23, maturity: 'beta',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MONTHLY RETAINER MODULES (ops / support capacity — not infrastructure)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'retainer-support-starter',
    name: 'Support Retainer Starter',
    tier: 'starter',
    category: 'retainer',
    price_monthly_paise: 99900,
    price_annual_paise:  84900,
    features: ['8 engineering hours / month', 'Ticket review during staff hours', 'Hours recorded on tickets', 'Runbook reviews', 'Unused hours do not roll over'],
    short_description: 'Monthly support capacity for small production fleets.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
    available_billing_cycles: ['monthly'],
    retainer_hours_monthly: 8,
  },
  {
    id: 'retainer-support-pro',
    name: 'Support Retainer Pro',
    tier: 'pro',
    category: 'retainer',
    price_monthly_paise: 249900,
    price_annual_paise:  212900,
    features: ['20 engineering hours / month', 'Priority staff queue', 'Hours recorded on tickets', 'Monthly architecture review', 'Change window coordination'],
    short_description: 'Priority monthly ops retainer for growing teams.',
    is_active: true, is_popular: true, sort_order: 20, maturity: 'ga',
    available_billing_cycles: ['monthly'],
    retainer_hours_monthly: 20,
  },
  {
    id: 'retainer-devops',
    name: 'Managed DevOps Retainer',
    tier: 'business',
    category: 'retainer',
    price_monthly_paise: 499900,
    price_annual_paise:  424900,
    features: ['40 engineering hours / month', 'Escalation via support tickets', 'Infra as code + CI/CD ownership', 'Incident postmortems', 'Quarterly capacity planning'],
    short_description: 'Hands-on DevOps retainer for mission-critical workloads.',
    is_active: true, is_popular: false, sort_order: 30, maturity: 'ga',
    available_billing_cycles: ['monthly'],
    retainer_hours_monthly: 40,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // DNS / PAGES / KV / QUEUES / ANALYTICS — paid starters (was inventory-only)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'dns-starter',
    name: 'DNS Zones Starter',
    tier: 'starter',
    category: 'dns',
    price_monthly_paise: 99000,
    price_annual_paise:  84000,
    features: ['5 authoritative zones', 'A/AAAA/CNAME/MX/TXT', 'API + portal console', 'Email support'],
    short_description: 'Paid DNS zones for production domains (inventory was free to create — now SKU-gated).',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'dns-license-starter',
    name: 'VaultDNS License Starter',
    tier: 'starter',
    category: 'dns',
    price_monthly_paise: 199900,
    price_annual_paise:  169900,
    features: ['Licensed zone console', 'Record publish when PowerDNS is healthy', 'API access', 'INR + GST invoice', 'India support'],
    short_description: 'Licensed VaultDNS for production domains. Authoritative publish requires a healthy adapter.',
    is_active: true, is_popular: false, sort_order: 11, maturity: 'ga',
  },
  {
    id: 'dns-license-pro',
    name: 'VaultDNS License Pro',
    tier: 'pro',
    category: 'dns',
    price_monthly_paise: 499900,
    price_annual_paise:  424900,
    features: ['More licensed zones', 'White-label nameserver notes', 'API access', 'Priority support', 'Metered queries'],
    short_description: 'Licensed VaultDNS with a higher zone seat cap.',
    is_active: true, is_popular: true, sort_order: 12, maturity: 'ga',
  },
  {
    id: 'dns-license-business',
    name: 'VaultDNS License Business',
    tier: 'business',
    category: 'dns',
    price_monthly_paise: 1499900,
    price_annual_paise:  1274900,
    features: ['Business zone seats', 'Dedicated instance option', 'White-label', 'API access', 'Priority support'],
    short_description: 'Licensed VaultDNS for larger portfolios.',
    is_active: true, is_popular: false, sort_order: 13, maturity: 'ga',
  },
  {
    id: 'pages-starter',
    name: 'VaultPages Starter',
    tier: 'starter',
    category: 'pages',
    price_monthly_paise: 149000,
    price_annual_paise:  126000,
    features: ['Pages project inventory', 'Stored git remote', 'Optional stored hostname', 'Builder status on the desk', 'Email support'],
    short_description: 'Pages project inventory. A global CDN deploy is not claimed.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'kv-starter',
    name: 'VaultKV Starter',
    tier: 'starter',
    category: 'kv_store',
    price_monthly_paise: 99000,
    price_annual_paise:  84000,
    features: ['1 KV namespace', '1 GB storage', 'API access', 'Email support'],
    short_description: 'Account key-value namespace for application config. Not edge KV.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'queues-starter',
    name: 'VaultQueues Starter',
    tier: 'starter',
    category: 'queues',
    price_monthly_paise: 149000,
    price_annual_paise:  126000,
    features: ['Queue inventory', 'Stored max length', 'Optional failed-queue name', 'Broker status on the desk', 'Email support'],
    short_description: 'Queue inventory for application workloads. A live broker is not claimed.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'analytics-starter',
    name: 'VaultAnalytics Starter',
    tier: 'starter',
    category: 'analytics',
    price_monthly_paise: 249000,
    price_annual_paise:  211000,
    features: ['5 analytics sites', 'First-party event ingest', 'Query API', 'Portal + admin consoles', 'First-party event store'],
    short_description: 'First-party product analytics (VaultAnalytics) — paid site capacity.',
    is_active: true, is_popular: true, sort_order: 25, maturity: 'ga',
  },
  {
    id: 'analytics-license-pro',
    name: 'VaultAnalytics License Pro',
    tier: 'pro',
    category: 'analytics',
    price_monthly_paise: 499000,
    price_annual_paise:  424000,
    features: ['25 analytics sites', 'Funnels and retention', 'White-label query API', 'First-party ingest', 'Metered events'],
    short_description: 'Licensed VaultAnalytics — pro sites, funnels, retention, and white-label.',
    is_active: true, is_popular: false, sort_order: 26, maturity: 'ga',
  },
  {
    id: 'analytics-license-business',
    name: 'VaultAnalytics License Business',
    tier: 'business',
    category: 'analytics',
    price_monthly_paise: 1499000,
    price_annual_paise:  1274000,
    features: ['100 analytics sites', 'Dedicated instance option', 'White-label', 'Funnels and retention', 'Metered events'],
    short_description: 'Licensed VaultAnalytics — business capacity with a dedicated instance option.',
    is_active: true, is_popular: false, sort_order: 27, maturity: 'ga',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // WORDPRESS + DEDICATED — replace marketing drift IDs
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'wordpress-managed',
    name: 'Managed WordPress',
    tier: 'pro',
    category: 'wordpress',
    price_monthly_paise: 249000,
    price_annual_paise:  211000,
    features: ['Managed WordPress stack', 'Staging label on the catalog row', 'Update work is staff-scoped', 'backup-daily is a separate SKU', 'Malware scan is not a published cleaner', 'Ticket review during staff hours'],
    short_description: 'Managed WordPress SKU. Staging and backup bullets are catalog labels until fulfillment records them.',
    is_active: true, is_popular: true, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'dedicated-metal',
    name: 'Dedicated Metal',
    tier: 'enterprise',
    category: 'dedicated',
    price_monthly_paise: 5999000,
    price_annual_paise:  5099000,
    features: ['Dedicated physical host', 'Console access delivered by staff', 'Custom RAM/disk', 'Uplink class confirmed at fulfillment', 'Local engineering support'],
    short_description: 'Bare-metal dedicated servers — India-first premium positioning.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // EMAIL / WEBSITE BUILDER / BACKUP / DOMAINS — close marketing-only gaps
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'email-starter',
    name: 'Email Starter',
    tier: 'starter',
    category: 'email_hosting',
    price_monthly_paise: 19900,
    price_annual_paise:  16900,
    features: ['5 mailboxes', '10 GB NVMe per mailbox', 'IMAP/SMTP after credential delivery', 'Spam/virus filter', 'DKIM/SPF/DMARC guidance'],
    short_description: 'Premium business email for small teams — India-first support.',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'email-business',
    name: 'Email Business',
    tier: 'business',
    category: 'email_hosting',
    price_monthly_paise: 49900,
    price_annual_paise:  42400,
    features: ['25 mailboxes', '50 GB NVMe per mailbox', 'ActiveSync', 'Aliases + forwarders', 'Priority support'],
    short_description: 'Business email with ActiveSync and priority support.',
    is_active: true, is_popular: true, sort_order: 20, maturity: 'ga',
  },
  {
    id: 'website-builder-starter',
    name: 'Website Builder Starter',
    tier: 'starter',
    category: 'website_builder',
    price_monthly_paise: 99900,
    price_annual_paise:  84900,
    features: ['1 published site', 'Template library', 'Custom domain', 'SSL', 'India support'],
    short_description: 'Managed website builder for SMBs (provisioned manually until builder plane is GA).',
    is_active: true, is_popular: true, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'backup-daily',
    name: 'Daily Backup Retainer',
    tier: 'starter',
    category: 'backup',
    price_monthly_paise: 49900,
    price_annual_paise:  42400,
    features: ['Daily backup SKU', 'Retention confirmed at fulfillment', 'Restore requests by ticket', 'Email restore requests', 'Portal status'],
    short_description: 'Customer-visible daily backup add-on (separate from platform DB dumps).',
    is_active: true, is_popular: false, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'reseller-hosting-starter',
    name: 'Reseller Hosting Starter',
    tier: 'starter',
    category: 'reseller',
    price_monthly_paise: 299900,
    price_annual_paise:  254900,
    features: ['25 client accounts', 'White-label nameservers (manual)', '100 GB NVMe pool', 'Priority ticket queue', 'Partner portal access'],
    short_description: 'Agency reseller hosting pack — accounts provisioned manually until panel automation is live.',
    is_active: true, is_popular: true, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'reseller-panel-license-starter',
    name: 'Reseller Panel License Starter',
    tier: 'starter',
    category: 'reseller',
    price_monthly_paise: 499900,
    price_annual_paise:  424900,
    features: ['Reseller office license', '25 customer seats', 'Storefront + brand kit', '2 API keys', '365-day term with 7-day grace'],
    short_description: 'Licensed reseller panel — starter seats, white-label brand kit, metered API.',
    is_active: true, is_popular: false, sort_order: 20, maturity: 'ga',
  },
  {
    id: 'reseller-panel-license-pro',
    name: 'Reseller Panel License Pro',
    tier: 'pro',
    category: 'reseller',
    price_monthly_paise: 999900,
    price_annual_paise:  849900,
    features: ['Reseller office license', '250 customer seats', 'Custom domain white-label', 'Webhooks + modules', '10 API keys'],
    short_description: 'Licensed reseller panel — pro seats, custom domain, webhooks, and module entitlements.',
    is_active: true, is_popular: true, sort_order: 30, maturity: 'ga',
  },
  {
    id: 'reseller-panel-license-business',
    name: 'Reseller Panel License Business',
    tier: 'business',
    category: 'reseller',
    price_monthly_paise: 2499900,
    price_annual_paise:  2124900,
    features: ['Reseller office license', '1,000 customer seats', 'Dedicated instance option', 'Hide platform brand', '25 API keys'],
    short_description: 'Licensed reseller panel — business seats, dedicated instance option, full white-label.',
    is_active: true, is_popular: false, sort_order: 40, maturity: 'ga',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CDN / WAF (beta control plane — premium pricing; push adapters may be manual)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'cdn-starter',
    name: 'VaultCDN Starter',
    tier: 'starter',
    category: 'cdn',
    price_monthly_paise: 149900,
    price_annual_paise:  127400,
    features: [
      'CDN policy console',
      '1 origin / domain',
      'Cache TTL controls',
      'India support',
      'Manual edge push until adapter live',
    ],
    short_description: 'CDN control-plane SKU (beta). Not a global Anycast fleet claim.',
    is_active: true, is_popular: true, sort_order: 10, maturity: 'beta',
    admin_notes: 'Fulfill via edge_cdn_policies + staff/partner push.',
  },
  {
    id: 'cdn-pro',
    name: 'VaultCDN Pro',
    tier: 'pro',
    category: 'cdn',
    price_monthly_paise: 499900,
    price_annual_paise:  424900,
    features: [
      '5 origins',
      'Custom cache keys (manual)',
      'Priority ticket queue',
      'Usage metering ready',
      'Adapter push when connector=real',
    ],
    short_description: 'CDN Pro control plane (beta).',
    is_active: true, is_popular: false, sort_order: 20, maturity: 'beta',
  },
  {
    id: 'waf-starter',
    name: 'VaultWAF Starter',
    tier: 'starter',
    category: 'waf',
    price_monthly_paise: 199900,
    price_annual_paise:  169900,
    features: [
      'WAF policy console',
      'OWASP Core ruleset metadata',
      'Detect or block mode',
      'Mirrors to security rules table',
      'Not a scrubbing network until adapter live',
    ],
    short_description: 'WAF control-plane SKU (beta). Honesty: nginx rate-limit ≠ WAF fleet.',
    is_active: true, is_popular: true, sort_order: 10, maturity: 'beta',
  },
  {
    id: 'marketplace-publisher',
    name: 'Marketplace Publisher Seat',
    tier: 'business',
    category: 'marketplace',
    price_monthly_paise: 999900,
    price_annual_paise:  849900,
    features: [
      'Publisher org profile',
      'Submit listings for review',
      'Private offer tooling',
      'Revenue share via staff payouts',
      'App Store listing management',
    ],
    short_description: 'ISV / partner publisher seat for VaultHost App Store.',
    is_active: true, is_popular: true, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'vdr-coneshare-starter',
    name: 'VaultVDR Starter',
    tier: 'starter',
    category: 'marketplace',
    price_monthly_paise: 249900,
    price_annual_paise:  212400,
    features: [
      'Deal-room and VaultVDR bind',
      'NDA gate + watermark links',
      'Engagement activity into VaultHost',
      'Partner / investor room kinds',
      'Self-hosted data residency',
    ],
    short_description:
      'VaultVDR entitlement for watermarked viewing, NDA gates, and deal-room collaboration.',
    is_active: true, is_popular: true, sort_order: 20, maturity: 'beta',
    admin_notes: 'Fulfill by enabling first-party VaultVDR; ConeShare overlay is optional.',
  },
  {
    id: 'deal-room-license-starter',
    name: 'Deal Room License Starter',
    tier: 'starter',
    category: 'marketplace',
    price_monthly_paise: 199900,
    price_annual_paise:  169900,
    features: ['3 active rooms', 'NDA gate', 'Participant invites', 'Document notes', 'Metered seats'],
    short_description: 'Licensed deal rooms — starter seats for partner and quote collaboration.',
    is_active: true, is_popular: false, sort_order: 23, maturity: 'ga',
  },
  {
    id: 'deal-room-license-pro',
    name: 'Deal Room License Pro',
    tier: 'pro',
    category: 'marketplace',
    price_monthly_paise: 499900,
    price_annual_paise:  424900,
    features: ['15 active rooms', 'VaultVDR bind', 'White-label', 'NDA gate', 'Metered seats'],
    short_description: 'Licensed deal rooms — pro seats with VDR bind and white-label.',
    is_active: true, is_popular: true, sort_order: 24, maturity: 'ga',
  },
  {
    id: 'deal-room-license-business',
    name: 'Deal Room License Business',
    tier: 'business',
    category: 'marketplace',
    price_monthly_paise: 1499900,
    price_annual_paise:  1274900,
    features: ['50 active rooms', 'Dedicated instance option', 'White-label', 'VaultVDR bind', 'Metered seats'],
    short_description: 'Licensed deal rooms — business seats with a dedicated instance option.',
    is_active: true, is_popular: false, sort_order: 25, maturity: 'ga',
  },
  {
    id: 'vdr-license-pro',
    name: 'VaultVDR License Pro',
    tier: 'pro',
    category: 'marketplace',
    price_monthly_paise: 499900,
    price_annual_paise:  424900,
    features: ['15 VDR rooms', 'Watermark + NDA gate', 'White-label share links', 'Audit trail', 'Metered views'],
    short_description: 'Licensed first-party VaultVDR — pro rooms, watermark, NDA, and white-label.',
    is_active: true, is_popular: false, sort_order: 21, maturity: 'beta',
  },
  {
    id: 'vdr-license-business',
    name: 'VaultVDR License Business',
    tier: 'business',
    category: 'marketplace',
    price_monthly_paise: 1499900,
    price_annual_paise:  1274900,
    features: ['50 VDR rooms', 'Dedicated instance option', 'White-label', 'Download lock', 'Metered views'],
    short_description: 'Licensed first-party VaultVDR — business rooms with a dedicated instance option.',
    is_active: true, is_popular: false, sort_order: 22, maturity: 'beta',
  },
  {
    id: 'onion-hosting-starter',
    name: 'Onion Hosting Starter',
    tier: 'starter',
    category: 'privacy',
    price_monthly_paise: 99900,
    price_annual_paise:  84900,
    features: [
      '1 .onion service mapping',
      'Portal onion console',
      'Requires Tor daemon on node',
      'Manual provision until connector online',
      'India support',
    ],
    short_description:
      'Privacy ingress SKU — Tor onion hostname for an eligible service. Not a global anonymity network claim.',
    is_active: true, is_popular: true, sort_order: 10, maturity: 'beta',
    admin_notes: 'Status pending_manual until tor-onion connector health ok.',
  },
  {
    id: 'dedicated-ip-addon',
    name: 'Static IPv4 Add-on',
    tier: 'starter',
    category: 'static_ip',
    price_monthly_paise: 49900,
    price_annual_paise: 42400,
    features: [
      'One static IPv4 on an eligible service',
      'Portal address after fulfillment records it',
      'No complimentary IPv6 block',
      'India support',
    ],
    short_description: 'Paid static IPv4 add-on. Address appears after fulfillment records it.',
    is_active: true, is_popular: true, sort_order: 10, maturity: 'ga',
  },
  {
    id: 'ssl-dv-starter',
    name: 'SSL DV Starter',
    tier: 'starter',
    category: 'ssl',
    price_monthly_paise: 29900,
    price_annual_paise: 25400,
    features: [
      'Domain-validated certificate request',
      'Portal certificate desk',
      'Manual issue until connector is live',
      'India support',
    ],
    short_description: 'Paid DV SSL request SKU. Not a free certificate giveaway.',
    is_active: true, is_popular: true, sort_order: 10, maturity: 'beta',
  },
  {
    id: 'ddos-protect-starter',
    name: 'DDoS Protect Starter',
    tier: 'starter',
    category: 'ddos',
    price_monthly_paise: 249900,
    price_annual_paise: 212400,
    features: [
      'Incident ticket path with service id',
      'Staff response retainer hours',
      'No published scrubbing capacity',
      'India support',
    ],
    short_description: 'Paid DDoS incident SKU. Not a global scrubbing network claim.',
    is_active: true, is_popular: true, sort_order: 10, maturity: 'beta',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CUSTOM COMPUTE — catalog floor. Live checkout prices from CUSTOM_COMPUTE_RATES_PAISE.
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'custom-compute',
    name: 'Custom Cloud Compute',
    tier: 'custom',
    category: 'cloud_vps',
    price_monthly_paise: customComputeFloorMonthlyPaise(),
    price_annual_paise: Math.round(customComputeFloorMonthlyPaise() * 0.833),
    features: [
      'vCPU, RAM, and NVMe sized at checkout',
      'Priced from registry unit rates',
      'Capacity confirmed at fulfillment',
      'India support',
    ],
    short_description: 'Custom cloud instance priced from registry vCPU, RAM, and disk rates.',
    is_active: true, sort_order: 90, maturity: 'ga',
  },

];

/** Domain TLD registration SKUs — prices from DOMAIN_PRICING (INR → paise). */
const DOMAIN_PLANS: PlanDefinition[] = DOMAIN_PRICING.map((d, i) => {
  const slug = d.tld.replace(/^\./, '').replace(/\./g, '');
  const paise = Math.round(Number(d.registration) * 100);
  return {
    id: `domain-${slug}`,
    name: `${d.tld} Domain Registration`,
    tier: 'domain' as const,
    category: 'domains' as const,
    price_monthly_paise: paise,
    price_annual_paise: paise,
    features: [
      `${d.tld} registration priced per year`,
      'Checkout term 1–10 years',
      'DNS at VaultDNS optional',
      'WHOIS privacy when registrar supports',
      'Renewal reminder',
    ],
    short_description: `Register a ${d.tld} domain for 1–10 years (fulfilled via registrar adapter / staff).`,
    is_active: true,
    is_popular: Boolean(d.popular),
    sort_order: 10 + i,
    maturity: 'ga' as const,
    available_billing_cycles: ['annual' as const],
  };
});

/** Full catalog — core SKUs + every DOMAIN_PRICING TLD. */
export const PLAN_REGISTRY: PlanDefinition[] = [...CORE_PLAN_REGISTRY, ...DOMAIN_PLANS];

// ─── Derived Maps (pre-computed for O(1) lookup) ──────────────────────────────

/**
 * Map from plan ID to PlanDefinition.
 * Built once at module load time — O(1) lookups in hot paths.
 */
export const PLAN_MAP: Readonly<Record<string, PlanDefinition>> = Object.freeze(
  Object.fromEntries(PLAN_REGISTRY.map((p) => [p.id, p]))
);

/**
 * Legacy compatibility export.
 * lib/data/all-plans.ts re-exports this as CORE_HOSTING_PLANS.
 * Any code importing from all-plans.ts automatically gets data from this registry.
 */
export const CORE_HOSTING_PLANS: Readonly<Record<string, ReturnType<typeof planToLegacyShape>>> =
  Object.freeze(
    Object.fromEntries(PLAN_REGISTRY.map((p) => [p.id, planToLegacyShape(p)]))
  );
