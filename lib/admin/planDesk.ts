/**
 * Admin plan desk helpers. Catalog prices in DB are rupees; registry is paise.
 */

import { getAnnualPricing } from '@/lib/billing/pricingMath';
import { PLAN_MAP, PLAN_REGISTRY, type PlanDefinition } from '@/lib/platform/plan-registry';

export type PlanRow = Record<string, unknown>;

export const PLAN_CATEGORY_LABELS: Record<string, string> = {
  shared_hosting: 'Shared hosting',
  vps: 'VPS',
  cloud_vps: 'Cloud VPS',
  wordpress: 'WordPress',
  dedicated: 'Dedicated',
  reseller: 'Reseller',
  email_hosting: 'Email',
  website_builder: 'Website builder',
  edge_compute: 'Workers / edge',
  object_storage: 'Object storage',
  ai_services: 'AI',
  analytics: 'Analytics',
  containers: 'Containers',
  managed_db: 'Databases',
  dns: 'DNS',
  tunnels: 'Tunnels',
  pages: 'Pages',
  kv_store: 'KV / Edge SQL',
  queues: 'Queues',
  cloud_vpn: 'VPN',
  retainer: 'Retainers',
  backup: 'Backup',
  domains: 'Domains',
  cdn: 'CDN',
  waf: 'WAF',
  marketplace: 'Marketplace',
  privacy: 'Privacy',
};

export function formatPlanInr(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function normalizePlanFeatures(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item)).filter(Boolean);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map((item) => String(item)).filter(Boolean);
      } catch {
        // fall through to newline split
      }
    }
    return trimmed.split('\n').map((line) => line.trim()).filter(Boolean);
  }
  return [];
}

export function normalizePlanPayload(payload: PlanRow): PlanRow {
  return {
    ...payload,
    name: String(payload.name || '').trim(),
    tier: String(payload.tier || 'custom').trim() || 'custom',
    price_monthly: Number(payload.price_monthly) || 0,
    price_annual: Number(payload.price_annual) || 0,
    sort_order: payload.sort_order == null || payload.sort_order === '' ? 10 : Number(payload.sort_order) || 0,
    cpu: payload.cpu == null || payload.cpu === '' ? null : String(payload.cpu),
    ram: payload.ram == null || payload.ram === '' ? null : String(payload.ram),
    storage: payload.storage == null || payload.storage === '' ? null : String(payload.storage),
    bandwidth: payload.bandwidth == null || payload.bandwidth === '' ? null : String(payload.bandwidth),
    short_description: payload.short_description == null ? null : String(payload.short_description),
    features: normalizePlanFeatures(payload.features),
    is_popular: payload.is_popular === true || payload.is_popular === 'true',
    is_active: !(payload.is_active === false || payload.is_active === 'false'),
  };
}

export function isRetiredPlan(plan: PlanRow): boolean {
  const name = String(plan.name || '');
  const id = String(plan.id || '');
  return /retired/i.test(name) || /retired/i.test(id) || (plan.is_active === false && /free/i.test(name));
}

export function enrichPlan(plan: PlanRow): PlanRow {
  const id = String(plan.id || '');
  const registry: PlanDefinition | undefined = PLAN_MAP[id];
  const monthly = Number(plan.price_monthly);
  const registryMonthly = registry ? registry.price_monthly_paise / 100 : null;
  const drift =
    registryMonthly != null && Number.isFinite(monthly) && Math.abs(monthly - registryMonthly) > 0.009;
  return {
    ...plan,
    category: plan.category || registry?.category || plan.tier || 'custom',
    registry: Boolean(registry),
    registry_monthly: registryMonthly,
    price_drift: drift,
    retired: isRetiredPlan(plan) || registry?.is_active === false,
    maturity: registry?.maturity || plan.maturity || 'ga',
    short_description: plan.short_description || registry?.short_description || '',
    features: normalizePlanFeatures(plan.features).length
      ? normalizePlanFeatures(plan.features)
      : registry?.features || [],
    missing_from_db: Boolean(plan.missing_from_db),
  };
}

export function registryPlanToRow(plan: PlanDefinition): PlanRow {
  const monthly = plan.price_monthly_paise / 100;
  const annualMonthly = plan.price_annual_paise / 100;
  return enrichPlan({
    id: plan.id,
    slug: plan.id,
    name: plan.name,
    tier: plan.tier,
    category: plan.category,
    price_monthly: monthly,
    price_annual: getAnnualPricing(monthly, annualMonthly).annualTotal,
    short_description: plan.short_description,
    features: plan.features,
    is_popular: Boolean(plan.is_popular),
    is_active: plan.is_active !== false,
    sort_order: plan.sort_order ?? 10,
    provisioning_type: 'manual',
    missing_from_db: true,
  });
}

export function mergeCatalogPlans(dbPlans: PlanRow[]): PlanRow[] {
  const byId = new Map<string, PlanRow>();
  for (const plan of dbPlans) {
    const id = String(plan.id || '');
    if (id) byId.set(id, enrichPlan(plan));
  }
  for (const definition of PLAN_REGISTRY) {
    if (!byId.has(definition.id)) {
      byId.set(definition.id, registryPlanToRow(definition));
    }
  }
  return [...byId.values()];
}

export function groupPlans(plans: PlanRow[]): Array<{ category: string; label: string; plans: PlanRow[] }> {
  const buckets = new Map<string, PlanRow[]>();
  for (const plan of plans) {
    const category = String(plan.category || plan.tier || 'custom');
    const list = buckets.get(category) || [];
    list.push(plan);
    buckets.set(category, list);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, rows]) => ({
      category,
      label: PLAN_CATEGORY_LABELS[category] || category.replace(/_/g, ' '),
      plans: rows.sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0)),
    }));
}

export function summarizePlans(plans: PlanRow[]) {
  return {
    count: plans.length,
    sellable: plans.filter((plan) => plan.is_active !== false && !plan.retired).length,
    retired: plans.filter((plan) => plan.retired || plan.is_active === false).length,
    drift: plans.filter((plan) => plan.price_drift).length,
    unsynced: plans.filter((plan) => plan.missing_from_db).length,
  };
}
