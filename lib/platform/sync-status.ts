/**
 * Operator-facing catalog sync snapshot.
 * Apps sync remains Admin → Platform apps (syncPlatformApps).
 * Plans remain lib/platform/plan-registry.ts.
 */

import { APP_REGISTRY } from '@/lib/apps/registry';
import { FIRST_PARTY_LISTINGS } from '@/lib/marketplace/catalog';
import { getActivePlans } from '@/lib/platform/plan-registry';
import { listDownloadArtifacts } from '@/lib/platform/downloads';

export type CatalogSyncSnapshot = {
  generatedAt: string;
  sources: {
    apps: { registry: number; note: string };
    plans: { active: number; note: string };
    modules: { firstParty: number; note: string };
    downloads: { artifacts: number; note: string };
    resellerCatalog: { note: string };
  };
};

export function getCatalogSyncSnapshot(): CatalogSyncSnapshot {
  return {
    generatedAt: new Date().toISOString(),
    sources: {
      apps: {
        registry: APP_REGISTRY.length,
        note: 'Admin → Platform apps upserts registry rows without flipping existing enabled toggles.',
      },
      plans: {
        active: getActivePlans().length,
        note: 'Plan IDs and paise prices come from lib/platform/plan-registry.ts only.',
      },
      modules: {
        firstParty: FIRST_PARTY_LISTINGS.length,
        note: 'Marketplace seeds stay in lib/marketplace/catalog.ts; staff publish extra listings from Admin → App Store.',
      },
      downloads: {
        artifacts: listDownloadArtifacts().length,
        note: 'SDK, OpenAPI, app packs, and module kits are generated from the same registries.',
      },
      resellerCatalog: {
        note: 'Reseller wholesale catalog and public storefront list prices both read the plan registry.',
      },
    },
  };
}
