import { z } from 'zod';

/**
 * Product contract — every VaultHost module is independently sellable,
 * licensable, meterable, and (when ready) separately deployable.
 */
export const ProductContractSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  apiPrefixes: z.array(z.string().min(1)),
  planCategories: z.array(z.string().min(1)),
  licenseSkuPrefix: z.string().min(1),
  meterProduct: z.string().min(1),
  deployable: z.boolean(),
  dedicatedInstance: z.boolean(),
  firstPartyReplacementFor: z.string().nullable(),
});

export type ProductContract = z.infer<typeof ProductContractSchema>;

export const PRODUCT_CONTRACTS: readonly ProductContract[] = [
  { id: 'commerce', name: 'Commerce', apiPrefixes: ['/api/checkout', '/api/razorpay', '/api/payments'], planCategories: ['vps', 'shared_hosting', 'cloud_vps'], licenseSkuPrefix: 'lic-commerce', meterProduct: 'commerce_orders', deployable: false, dedicatedInstance: false, firstPartyReplacementFor: null },
  { id: 'vps', name: 'VaultVPS', apiPrefixes: ['/api/cloud/vps'], planCategories: ['vps', 'cloud_vps'], licenseSkuPrefix: 'lic-vps', meterProduct: 'vps_hours', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'shared_hosting', name: 'Shared hosting', apiPrefixes: ['/api/cloud'], planCategories: ['shared_hosting', 'wordpress'], licenseSkuPrefix: 'lic-shared', meterProduct: 'shared_accounts', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'dns', name: 'VaultDNS', apiPrefixes: ['/api/cloud/dns', '/api/v1/dns'], planCategories: ['dns'], licenseSkuPrefix: 'lic-dns', meterProduct: 'dns_queries', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'storage', name: 'VaultStorage', apiPrefixes: ['/api/cloud/storage', '/api/v1/storage'], planCategories: ['object_storage'], licenseSkuPrefix: 'lic-storage', meterProduct: 'storage', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'workers', name: 'VaultWorkers', apiPrefixes: ['/api/cloud/workers', '/api/v1/workers'], planCategories: ['edge_compute'], licenseSkuPrefix: 'lic-workers', meterProduct: 'workers', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'tunnel', name: 'VaultTunnel', apiPrefixes: ['/api/cloud/tunnel', '/api/v1/tunnel'], planCategories: ['tunnels'], licenseSkuPrefix: 'lic-tunnel', meterProduct: 'tunnels', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'containers', name: 'VaultContainers', apiPrefixes: ['/api/cloud/containers', '/api/v1/containers'], planCategories: ['containers'], licenseSkuPrefix: 'lic-containers', meterProduct: 'containers', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'pages', name: 'VaultPages', apiPrefixes: ['/api/cloud/pages', '/api/v1/pages'], planCategories: ['pages'], licenseSkuPrefix: 'lic-pages', meterProduct: 'pages_builds', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'kv', name: 'VaultKV', apiPrefixes: ['/api/cloud/kv', '/api/v1/kv'], planCategories: ['kv_store'], licenseSkuPrefix: 'lic-kv', meterProduct: 'kv_ops', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'queues', name: 'VaultQueues', apiPrefixes: ['/api/cloud/queues', '/api/v1/queues'], planCategories: ['queues'], licenseSkuPrefix: 'lic-queues', meterProduct: 'queue_ops', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'managed_db', name: 'Managed databases', apiPrefixes: ['/api/cloud/managed-db'], planCategories: ['managed_db'], licenseSkuPrefix: 'lic-db', meterProduct: 'managed_db', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'cdn', name: 'VaultCDN', apiPrefixes: ['/api/cloud/cdn'], planCategories: ['cdn'], licenseSkuPrefix: 'lic-cdn', meterProduct: 'cdn_gb', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'waf', name: 'VaultWAF', apiPrefixes: ['/api/cloud/waf'], planCategories: ['waf'], licenseSkuPrefix: 'lic-waf', meterProduct: 'waf_requests', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'ai', name: 'VaultAI Gateway', apiPrefixes: ['/api/cloud/ai-gateway'], planCategories: ['ai_services'], licenseSkuPrefix: 'lic-ai', meterProduct: 'ai_tokens', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'analytics', name: 'VaultAnalytics', apiPrefixes: ['/api/v1/analytics', '/api/portal/analytics'], planCategories: ['analytics'], licenseSkuPrefix: 'lic-analytics', meterProduct: 'analytics_events', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: 'mixpanel' },
  { id: 'reseller_panel', name: 'Reseller panel', apiPrefixes: ['/api/reseller', '/api/v1/reseller'], planCategories: ['reseller'], licenseSkuPrefix: 'lic-reseller-panel', meterProduct: 'reseller_api', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'deal_room', name: 'Deal rooms', apiPrefixes: ['/api/deal-room'], planCategories: ['marketplace'], licenseSkuPrefix: 'lic-deal-room', meterProduct: 'deal_room_seats', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'vdr', name: 'VaultVDR', apiPrefixes: ['/api/vdr', '/api/webhooks/coneshare', '/api/opensource'], planCategories: ['marketplace'], licenseSkuPrefix: 'lic-vdr', meterProduct: 'vdr_views', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: 'coneshare' },
  { id: 'onion', name: 'Onion hosting', apiPrefixes: ['/api/cloud/onion'], planCategories: ['privacy'], licenseSkuPrefix: 'lic-onion', meterProduct: 'onion_hours', deployable: true, dedicatedInstance: true, firstPartyReplacementFor: null },
  { id: 'marketplace', name: 'Modules marketplace', apiPrefixes: ['/api/marketplace'], planCategories: ['marketplace'], licenseSkuPrefix: 'lic-marketplace', meterProduct: 'marketplace_seats', deployable: false, dedicatedInstance: false, firstPartyReplacementFor: null },
  { id: 'org', name: 'Organizations', apiPrefixes: ['/api/portal'], planCategories: [], licenseSkuPrefix: 'lic-org', meterProduct: 'org_seats', deployable: false, dedicatedInstance: false, firstPartyReplacementFor: null },
  { id: 'support', name: 'Support', apiPrefixes: ['/api/portal'], planCategories: [], licenseSkuPrefix: 'lic-support', meterProduct: 'support_tickets', deployable: false, dedicatedInstance: false, firstPartyReplacementFor: null },
  { id: 'usage', name: 'Usage & cost', apiPrefixes: ['/api/portal/usage'], planCategories: [], licenseSkuPrefix: 'lic-usage', meterProduct: 'usage_queries', deployable: false, dedicatedInstance: false, firstPartyReplacementFor: null },
] as const;

export function getProductContract(id: string): ProductContract | undefined {
  return PRODUCT_CONTRACTS.find((p) => p.id === id);
}

export function assertProductContract(value: unknown): ProductContract {
  return ProductContractSchema.parse(value);
}
