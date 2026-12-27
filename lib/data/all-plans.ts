/**
 * @deprecated-import — Do not add new plans here.
 *
 * CANONICAL SOURCE OF TRUTH: lib/platform/plan-registry.ts
 * To add or change plans: edit PLAN_REGISTRY in plan-registry.ts
 * then run: node tools/sync-plans.mjs --write
 *
 * This file is kept for backward compatibility with existing imports.
 * CORE_HOSTING_PLANS is re-exported from the registry (plus short-ID aliases).
 */
import { CLOUD_PRICING, DOMAIN_PRICING } from './cloud-pricing';
import {
  CORE_HOSTING_PLANS as REGISTRY_CORE_HOSTING_PLANS,
  getPlan,
  planToLegacyShape,
} from '@/lib/platform/plan-registry';

export interface Plan {
  id: string;
  name: string;
  tier: string;
  price_monthly: number;
  price_annual: number;
  features: string[];
  short_description: string;
}

/**
 * Static catalog of all core hosting plans — sourced from plan-registry.
 * Short aliases (e.g. `nano` → `vps-nano`) preserved for legacy checkout URLs.
 */
export const CORE_HOSTING_PLANS: Record<string, Plan> = (() => {
  const fromRegistry: Record<string, Plan> = {
    ...(REGISTRY_CORE_HOSTING_PLANS as Record<string, Plan>),
  };

  // Short-ID aliases for historical marketing / checkout links
  const aliases: Array<[string, string]> = [
    ['nano', 'vps-nano'],
    ['standard', 'vps-standard'],
    ['pro', 'vps-pro'],
    ['elite', 'vps-elite'],
  ];

  for (const [alias, canonical] of aliases) {
    const plan = fromRegistry[canonical];
    if (plan && !fromRegistry[alias]) {
      fromRegistry[alias] = { ...plan, id: alias };
    }
  }

  return fromRegistry;
})();

/**
 * Universal plan resolver. Given ANY planId from any marketing page or query string,
 * returns a fully structured Plan object with zero risk of "Plan Not Found".
 */
export function resolvePlan(planId: string, searchParams?: { get: (name: string) => string | null } | null): Plan {
  const cleanId = (planId || '').trim().toLowerCase();

  // 1. Custom compute calculator
  if (cleanId === 'custom') {
    const vcpu = Number(searchParams?.get('vcpu') || 4);
    const ram = Number(searchParams?.get('ram') || 8);
    const storage = Number(searchParams?.get('storage') || 100);
    // Enterprise compute rates (transparent INR pricing)
    const vcpuCost = vcpu * 1488;
    const ramCost = ram * 211;
    const storageCost = storage * 6.7;
    const customPrice = Math.round(vcpuCost + ramCost + storageCost);

    return {
      id: 'custom',
      name: 'Custom Cloud Compute',
      tier: 'cloud',
      price_monthly: customPrice,
      price_annual: Math.round(customPrice * 12 * 0.833), // 16.7% discount (2 mo free)
      features: [`${vcpu} vCPU labels`, `${ram} GB RAM labels`, `${storage} GB storage labels`, 'Capacity confirmed at fulfillment', 'INR billing', 'Portal credential delivery'],
      short_description: 'Custom configured cloud virtual server instance.',
    };
  }

  // 2. Plan registry is the SSOT for every published SKU.
  const registryPlan = getPlan(cleanId);
  if (registryPlan) {
    return planToLegacyShape(registryPlan);
  }

  // 2a. Direct match in CORE_HOSTING_PLANS aliases
  if (CORE_HOSTING_PLANS[cleanId]) {
    return CORE_HOSTING_PLANS[cleanId];
  }

  // 2b. Check with/without "vps-" prefix
  if (cleanId.startsWith('vps-') && CORE_HOSTING_PLANS[cleanId.replace('vps-', '')]) {
    return CORE_HOSTING_PLANS[cleanId.replace('vps-', '')];
  }
  if (!cleanId.startsWith('vps-') && CORE_HOSTING_PLANS[`vps-${cleanId}`]) {
    return CORE_HOSTING_PLANS[`vps-${cleanId}`];
  }

  // 3. Domain Registration — prefer plan-registry (SSOT); fall back to DOMAIN_PRICING display
  if (cleanId.startsWith('domain-')) {
    const registryDomain = getPlan(cleanId);
    if (registryDomain) return planToLegacyShape(registryDomain);

    const tldParam = searchParams?.get('tld') || '';
    const cleanTld = cleanId.replace('domain-', '');
    const domainInfo = DOMAIN_PRICING.find(
      d => d.tld === tldParam || d.tld.replace('.', '') === cleanTld || d.tld === '.' + cleanTld
    ) || { tld: `.${cleanTld || 'com'}`, registration: 899, renewal: 999, transfer: 799 };

    return {
      id: cleanId,
      name: `${domainInfo.tld} Domain Registration`,
      tier: 'domain',
      price_monthly: domainInfo.registration,
      price_annual: domainInfo.registration,
      features: ['WHOIS privacy when registrar supports', 'VaultDNS optional', 'Renewal reminder'],
      short_description: `1-year registration for ${domainInfo.tld} domain`,
    };
  }

  // 4. Cloud Edge Products in CLOUD_PRICING
  for (const prod of Object.values(CLOUD_PRICING)) {
    const found = prod.tiers.find(t => t.id === cleanId || t.id.toLowerCase() === cleanId);
    if (found && getPlan(found.id)) {
      return {
        id: cleanId,
        name: `${prod.productName} ${found.name}`,
        tier: prod.productId,
        price_monthly: found.monthlyPrice,
        price_annual: found.annualPrice,
        features: found.features,
        short_description: found.description,
      };
    }
  }

  // 5. Intelligent Fallback: Generate valid plan metadata from the ID
  // e.g. "cloud-vps-pro" -> "Cloud Vps Pro"
  const formattedName = cleanId
    .split(/[-_]/)
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

  return {
    id: cleanId || 'cloud-standard',
    name: formattedName ? `${formattedName} Hosting Plan` : 'VaultHost Cloud Standard',
    tier: cleanId.includes('vps') ? 'vps' : cleanId.includes('wp') ? 'wordpress' : 'cloud',
    price_monthly: 799,
    price_annual: 639,
    features: ['Catalog compute labels', 'Staff fulfillment after payment', 'Ticket review during staff hours'],
    short_description: `Production enterprise hosting plan for ${formattedName || 'VaultHost Cloud'}.`,
  };
}
