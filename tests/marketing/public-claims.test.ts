import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

const LANDINGS = [
  'app/(vaulthost)/vaulthost/kv/page.tsx',
  'app/(vaulthost)/vaulthost/tunnel/page.tsx',
  'app/(vaulthost)/vaulthost/ai-gateway/page.tsx',
  'app/(vaulthost)/vaulthost/storage/page.tsx',
  'app/(vaulthost)/vaulthost/workers/page.tsx',
  'app/(vaulthost)/vaulthost/pages/page.tsx',
  'app/(vaulthost)/vaulthost/queues/page.tsx',
  'app/(vaulthost)/vaulthost/serverless/page.tsx',
  'app/(vaulthost)/vaulthost/containers/page.tsx',
  'app/(vaulthost)/vaulthost/dns/page.tsx',
  'app/(vaulthost)/vaulthost/domains/page.tsx',
  'app/(vaulthost)/vaulthost/cdn/page.tsx',
  'app/(vaulthost)/vaulthost/waf/page.tsx',
  'app/(vaulthost)/vaulthost/onion/page.tsx',
  'app/(vaulthost)/vaulthost/backup/page.tsx',
  'app/(vaulthost)/vaulthost/retainers/page.tsx',
  'app/(vaulthost)/vaulthost/deal-room/page.tsx',
  'app/(vaulthost)/vaulthost/images/page.tsx',
  'app/(vaulthost)/vaulthost/stream/page.tsx',
  'app/(vaulthost)/vaulthost/services/page.tsx',
  'app/(vaulthost)/vaulthost/ddos/page.tsx',
  'app/(vaulthost)/vaulthost/load-balancer/page.tsx',
  'app/(vaulthost)/vaulthost/zero-trust/page.tsx',
  'app/(vaulthost)/vaulthost/security/page.tsx',
  'app/(vaulthost)/vaulthost/vectorize/page.tsx',
  'app/(vaulthost)/vaulthost/managed-supabase/page.tsx',
  'app/(vaulthost)/vaulthost/migration/page.tsx',
  'app/(vaulthost)/vaulthost/edge/page.tsx',
  'app/(vaulthost)/vaulthost/bot-management/page.tsx',
  'app/(vaulthost)/vaulthost/data-centers/page.tsx',
  'app/(vaulthost)/vaulthost/addons/page.tsx',
  'app/(vaulthost)/vaulthost/addons/object-storage/page.tsx',
  'app/(vaulthost)/vaulthost/addons/cdn/page.tsx',
  'app/(vaulthost)/vaulthost/addons/backups/page.tsx',
  'app/(vaulthost)/vaulthost/addons/dedicated-ip/page.tsx',
  'app/(vaulthost)/vaulthost/addons/website-builder/page.tsx',
  'app/(vaulthost)/vaulthost/compare/page.tsx',
  'app/(vaulthost)/vaulthost/compare/compare-client.tsx',
  'app/(vaulthost)/vaulthost/dedicated/page.tsx',
  'app/(vaulthost)/vaulthost/vps/page.tsx',
  'app/(vaulthost)/vaulthost/wordpress/page.tsx',
  'app/(vaulthost)/vaulthost/shared/page.tsx',
  'app/(vaulthost)/vaulthost/website-builder/page.tsx',
  'app/(vaulthost)/vaulthost/partner-api/page.tsx',
  'app/(vaulthost)/vaulthost/ci-cd/page.tsx',
  'app/(vaulthost)/vaulthost/vaultgit/page.tsx',
  'app/(vaulthost)/vaulthost/vaultautomation/page.tsx',
  'app/(vaulthost)/vaulthost/vaultchat/page.tsx',
  'app/(vaulthost)/vaulthost/ai-pipelines/page.tsx',
  'app/(vaulthost)/vaulthost/ai-ops/page.tsx',
  'app/(vaulthost)/vaulthost/monitoring/page.tsx',
  'app/(vaulthost)/vaulthost/analytics/page.tsx',
  'app/(vaulthost)/vaulthost/vaultanalytics/page.tsx',
  'components/hosting/vault-analytics-landing.tsx',
  'app/(vaulthost)/vaulthost/email/page.tsx',
  'app/(vaulthost)/vaulthost/email-routing/page.tsx',
  'app/(vaulthost)/vaulthost/email/titan/page.tsx',
  'app/(vaulthost)/vaulthost/email/workspace/page.tsx',
  'app/(vaulthost)/vaulthost/pricing/page.tsx',
  'app/(vaulthost)/vaulthost/pricing/pricing-client.tsx',
  'app/(vaulthost)/vaulthost/pricing/layout.tsx',
  'app/(vaulthost)/vaulthost/page.tsx',
  'app/(vaulthost)/vaulthost/vaulthost-home-content.tsx',
  'app/(vaulthost)/vaulthost/cloud/page.tsx',
  'app/(vaulthost)/vaulthost/cloud/cloud-content.tsx',
  'components/hosting/cloud-calculator.tsx',
];

const FORBIDDEN = [
  /Read Anywhere in <10ms/i,
  /Compatible with cloudflared/i,
  /ai\.elsxglobal\.com\/v1/i,
  /Save 40-60%/i,
  /Zero Egress Fees/i,
  /Zero data egress/i,
  /Live Anycast Propagation/i,
  /World'?s Fastest DNS/i,
  /Managed Kubernetes/i,
  /Deploy Instantly/i,
  /Built for Edge/i,
  /Unmetered DDoS Protection/i,
  /Average mitigation in under 3 seconds/i,
  /Always-On Free/i,
  /Sleep well during attacks/i,
  /Activate DDoS protection/i,
];

describe('public VaultHost marketing claims', () => {
  it('does not overstate live hyperscaler-style products on rewritten landings', () => {
    for (const file of LANDINGS) {
      const source = read(file);
      for (const pattern of FORBIDDEN) {
        expect(source, `${file} still matches ${pattern}`).not.toMatch(pattern);
      }
    }
  });

  it('describes inventory desks instead of a live global fleet', () => {
    expect(read('app/(vaulthost)/vaulthost/kv/page.tsx')).toMatch(/not edge KV/i);
    expect(read('app/(vaulthost)/vaulthost/storage/page.tsx')).toMatch(/this deployment/i);
    expect(read('app/(vaulthost)/vaulthost/tunnel/page.tsx')).toMatch(/hashed token/i);
    expect(read('app/(vaulthost)/vaulthost/ai-gateway/page.tsx')).toMatch(/AI_PUBLIC_CHAT_PATH/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/policy inventory/i);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).toMatch(/three signed-in desks/i);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).toMatch(/no live queue broker/i);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).not.toMatch(/exactly-once delivery semantics/i);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).not.toMatch(/absolutely zero cold starts/i);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).not.toMatch(/The End of Cold Starts/i);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).not.toMatch(/V8 Isolate Architecture/i);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).toMatch(/INR plus GST/i);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).toMatch(/CATALOG_TAX_NOTE/);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).not.toMatch(/GST extra/i);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).not.toMatch(/GST is extra/i);
    expect(read('app/(vaulthost)/vaulthost/serverless/page.tsx')).not.toMatch(/GST at checkout/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/three signed-in inventory desks/i);
    expect(read('app/(vaulthost)/vaulthost/domains/page.tsx')).toMatch(/registrar nameserver delegation/i);
    expect(read('app/(vaulthost)/vaulthost/domains/page.tsx')).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(read('app/(vaulthost)/vaulthost/domains/page.tsx')).not.toMatch(/GST extra/i);
    expect(read('app/(vaulthost)/vaulthost/domains/page.tsx')).not.toMatch(/lightning-fast globally distributed anycast/i);
    expect(read('app/(vaulthost)/vaulthost/ddos/page.tsx')).toMatch(/Portal Support/i);
    expect(read('app/(vaulthost)/vaulthost/ddos/page.tsx')).toMatch(/ddos-protect-starter/i);
    expect(read('app/(vaulthost)/vaulthost/ddos/page.tsx')).toMatch(/INR plus GST/i);
    expect(read('app/(vaulthost)/vaulthost/ddos/page.tsx')).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(read('app/(vaulthost)/vaulthost/ddos/page.tsx')).toMatch(/CATALOG_TAX_NOTE/);
    expect(read('app/(vaulthost)/vaulthost/ddos/page.tsx')).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(read('app/(vaulthost)/vaulthost/ddos/page.tsx')).not.toMatch(/GST extra/i);
    expect(read('app/(vaulthost)/vaulthost/ddos/page.tsx')).not.toMatch(/GST is extra/i);
    expect(read('app/(vaulthost)/vaulthost/ddos/page.tsx')).not.toMatch(/GST at checkout/i);
    expect(read('app/(vaulthost)/vaulthost/ssl/page.tsx')).toMatch(/INR plus GST/i);
    expect(read('app/(vaulthost)/vaulthost/ssl/page.tsx')).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(read('app/(vaulthost)/vaulthost/ssl/page.tsx')).toMatch(/CATALOG_TAX_NOTE/);
    expect(read('app/(vaulthost)/vaulthost/ssl/page.tsx')).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(read('app/(vaulthost)/vaulthost/ssl/page.tsx')).not.toMatch(/GST extra/i);
    expect(read('app/(vaulthost)/vaulthost/ssl/page.tsx')).not.toMatch(/GST is extra/i);
    expect(read('app/(vaulthost)/vaulthost/ssl/page.tsx')).not.toMatch(/GST at checkout/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Incident posture for this platform/i);
  });

  it('describes data-centers as checkout labels and office registry, not a PoP fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/data-centers/page.tsx');
    expect(source).toMatch(/India GA checkout labels/i);
    expect(source).toMatch(/DEPLOY_REGIONS/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/inventory labels/i);
    expect(source).toMatch(/INR plus GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).not.toMatch(/<10ms/i);
    expect(source).not.toMatch(/99\.99%/);
    expect(source).not.toMatch(/Interactive Network Map/i);
    expect(source).not.toMatch(/Tier-4/i);
    expect(source).not.toMatch(/Global Infrastructure Network/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/India GA checkout and inventory labels/i);
  });

  it('describes add-ons as registry SKUs and inventory desks', () => {
    const hub = read('app/(vaulthost)/vaulthost/addons/page.tsx');
    expect(hub).toMatch(/ddos-protect-starter|DDoS incident SKU/i);
    expect(hub).toMatch(/plan registry/i);
    expect(hub).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(hub).not.toMatch(/GST extra/i);
    expect(hub).not.toMatch(/GST is extra/i);
    expect(hub).not.toMatch(/DDoS protection add-on/i);
    expect(read('app/(vaulthost)/vaulthost/addons/object-storage/page.tsx')).toMatch(/this deployment/i);
    expect(read('app/(vaulthost)/vaulthost/addons/object-storage/page.tsx')).toMatch(/CATALOG_TAX_NOTE|CATALOG_TAX_STAT_LABEL/);
    expect(read('app/(vaulthost)/vaulthost/addons/object-storage/page.tsx')).not.toMatch(/GST extra/i);
    expect(read('app/(vaulthost)/vaulthost/addons/object-storage/page.tsx')).not.toMatch(/Rs 2\/GB/i);
    expect(read('app/(vaulthost)/vaulthost/addons/object-storage/page.tsx')).not.toMatch(/Egress to VaultHost servers is free/i);
    expect(read('app/(vaulthost)/vaulthost/addons/cdn/page.tsx')).toMatch(/policy inventory/i);
    expect(read('app/(vaulthost)/vaulthost/addons/cdn/page.tsx')).toMatch(/CATALOG_TAX_CARD_NOTE|CATALOG_TAX_NOTE/);
    expect(read('app/(vaulthost)/vaulthost/addons/cdn/page.tsx')).not.toMatch(/GST extra/i);
    expect(read('app/(vaulthost)/vaulthost/addons/cdn/page.tsx')).not.toMatch(/200\+ [Ee]dge/i);
    expect(read('app/(vaulthost)/vaulthost/addons/cdn/page.tsx')).not.toMatch(/Cloudflare/i);
    expect(read('app/(vaulthost)/vaulthost/addons/backups/page.tsx')).toMatch(/CATALOG_TAX_CARD_NOTE|CATALOG_TAX_NOTE/);
    expect(read('app/(vaulthost)/vaulthost/addons/backups/page.tsx')).not.toMatch(/GST extra/i);
    const addonSlice = read('lib/data/hosting-tiers-extended.ts').split('export const addonData')[1] || '';
    expect(addonSlice).not.toMatch(/Cloudflare Enterprise/i);
    expect(addonSlice).not.toMatch(/Rs 2\/GB/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/ddos-protect-starter/i);
  });

  it('describes compare as catalog SKUs and shipped desks, not a competitor price sheet', () => {
    const source = read('app/(vaulthost)/vaulthost/compare/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/inventory versus live runtime/i);
    expect(source).toMatch(/INR plus GST/i);
    expect(source).toMatch(/local engineering support/i);
    expect(source).toMatch(/data sovereignty/i);
    expect(source).not.toMatch(/Tier-4/i);
    expect(source).not.toMatch(/sub-10ms/i);
    expect(source).not.toMatch(/85%/);
    expect(source).not.toMatch(/The Competition/i);
    expect(source).not.toMatch(/AWS/i);
    expect(source).not.toMatch(/Azure/i);
    expect(source).not.toMatch(/GCP/i);
    expect(source).not.toMatch(/Hostinger/i);
    expect(source).not.toMatch(/GoDaddy/i);
    expect(source).not.toMatch(/Unmetered Terabit/i);
    expect(read('app/(vaulthost)/vaulthost/compare/compare-client.tsx')).toMatch(/plan registry/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/No competitor price table/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/compare maps published plan-registry SKUs/i);
  });

  it('describes dedicated as a registry SKU with staff fulfillment, not a facility fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/dedicated/page.tsx');
    expect(source).toMatch(/dedicated-metal/);
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/staff-managed/i);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).not.toMatch(/Tier-4/i);
    expect(source).not.toMatch(/99\.99%/);
    expect(source).not.toMatch(/Inspect Datacenter/i);
    expect(source).not.toMatch(/EPYC Compute-64/);
    expect(source).not.toMatch(/NVIDIA A100/);
    expect(source).not.toMatch(/4-Hour Hardware/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Dedicated Metal from the plan registry/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/dedicated sells Dedicated Metal/i);
  });

  it('describes VPS as registry SKUs with staff fulfillment, not a live hyperscaler fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/vps/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/vps-nano/);
    expect(source).toMatch(/staff-managed/i);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/firewallLive/);
    expect(source).not.toMatch(/Terabit/i);
    expect(source).not.toMatch(/4\.1%/);
    expect(source).not.toMatch(/AWS/i);
    expect(source).not.toMatch(/DigitalOcean/i);
    expect(source).not.toMatch(/Launch VPS in 60s/i);
    expect(source).not.toMatch(/unmetered egress/i);
    expect(source).not.toMatch(/AMD EPYC/i);
    expect(source).not.toMatch(/10 Gbps/i);
    expect(source).not.toMatch(/Geekbench/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/VaultHost VPS SKUs from the plan registry/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/vps sells vps-nano/i);
    expect(read('lib/platform/plan-registry.ts')).not.toMatch(/DDoS Protection \+ Snapshots/);
  });

  it('describes shared hosting as registry SKUs with staff fulfillment, not a bundled fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/shared/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/shared-starter/);
    expect(source).toMatch(/shared-business/);
    expect(source).toMatch(/shared-pro/);
    expect(source).toMatch(/staff-managed/i);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/catalog label/i);
    expect(source).toMatch(/separate email SKU|Mailboxes are/i);
    expect(source).not.toMatch(/Affordable/i);
    expect(source).not.toMatch(/cPanel/i);
    expect(source).not.toMatch(/Imunify/i);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/Unmetered NVMe/i);
    expect(source).not.toMatch(/Free Domain/i);
    expect(source).not.toMatch(/free wildcard/i);
    expect(source).not.toMatch(/99\.99%/);
    expect(source).not.toMatch(/1-click WordPress/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Shared hosting SKUs shared-starter/i);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/cPanel hosting India/);
    expect(read('lib/nav-config.ts')).not.toMatch(/From ₹99\/mo/);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/shared sells shared-starter/i);
    expect(read('lib/platform/plan-registry.ts')).not.toMatch(/cPanel Access/);
    expect(read('lib/platform/plan-registry.ts')).not.toMatch(/Free SSL \+ Domain/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/open-shared-hosting-after-credentials/);
  });

  it('describes website builder as a registry SKU with staff provision, not an AI site generator', () => {
    const source = read('app/(vaulthost)/vaulthost/website-builder/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/website-builder-starter/);
    expect(source).toMatch(/staff-managed|staff provision/i);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/builder plane/i);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).not.toMatch(/60 Seconds/i);
    expect(source).not.toMatch(/₹490/);
    expect(source).not.toMatch(/price: '₹99'/);
    expect(source).not.toMatch(/100\+/);
    expect(source).not.toMatch(/200\+/);
    expect(source).not.toMatch(/AI Content Generator/i);
    expect(source).not.toMatch(/Start Building Free/i);
    expect(source).not.toMatch(/Stripe/i);
    expect(source).not.toMatch(/Let's Encrypt/i);
    expect(source).not.toMatch(/TierPageClient/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Website Builder Starter from the plan registry/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/website-builder sells website-builder-starter/i);
    expect(read('lib/nav-config.ts')).toMatch(/Registry SKU, staff provision until GA/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/open-website-builder-after-credentials/);
    expect(read('app/(vaulthost)/vaulthost/addons/website-builder/page.tsx')).toMatch(/website-builder-starter/);
    expect(read('app/(vaulthost)/vaulthost/addons/website-builder/page.tsx')).toMatch(/builder plane/i);
  });

  it('describes CI/CD as Pages git inventory and staff deploy, not a live pipeline', () => {
    const source = read('app/(vaulthost)/vaulthost/ci-cd/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/pages-starter/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/builder status/i);
    expect(source).toMatch(/queued/i);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).not.toMatch(/60 Seconds/i);
    expect(source).not.toMatch(/60s/);
    expect(source).not.toMatch(/8\.2s/);
    expect(source).not.toMatch(/Connect GitHub/i);
    expect(source).not.toMatch(/GitHub Actions/i);
    expect(source).not.toMatch(/Bitbucket/i);
    expect(source).not.toMatch(/vh deploy/);
    expect(source).not.toMatch(/preview URL instantly/i);
    expect(source).not.toMatch(/zero downtime/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no CI\/CD catalog SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/ci-cd has no CI\/CD catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No pipeline SKU; Pages git inventory/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/store-pages-git-inventory/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/ci-cd/);
  });

  it('describes VaultGit as Pages git inventory, not a self-hosted git host', () => {
    const source = read('app/(vaulthost)/vaulthost/vaultgit/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/pages-starter/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/HTTPS git remote/i);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/\/vaulthost\/ci-cd/);
    expect(source).not.toMatch(/GitHub/i);
    expect(source).not.toMatch(/GitLab/i);
    expect(source).not.toMatch(/Bitbucket/i);
    expect(source).not.toMatch(/GitHub Actions/i);
    expect(source).not.toMatch(/₹99/);
    expect(source).not.toMatch(/₹499/);
    expect(source).not.toMatch(/₹1,999/);
    expect(source).not.toMatch(/₹4,999/);
    expect(source).not.toMatch(/MeitY/i);
    expect(source).not.toMatch(/Tier-IV/i);
    expect(source).not.toMatch(/Open VaultGit Portal/i);
    expect(source).not.toMatch(/Migrate from GitHub/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no git-host SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/vaultgit has no VaultGit catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No git SKU; Pages git inventory/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/vaultgit-pages-inventory/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/vaultgit/);
  });

  it('describes VaultAutomation as dual-control and retainers, not a visual workflow fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/vaultautomation/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/queues-starter/);
    expect(source).toMatch(/pages-starter/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/dual-control/i);
    expect(source).toMatch(/\/portal\/cloud/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).not.toMatch(/Zapier/i);
    expect(source).not.toMatch(/Gmail/i);
    expect(source).not.toMatch(/Slack/i);
    expect(source).not.toMatch(/Salesforce/i);
    expect(source).not.toMatch(/Shopify/i);
    expect(source).not.toMatch(/400\+/);
    expect(source).not.toMatch(/₹999/);
    expect(source).not.toMatch(/₹3,999/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/No Code Required/i);
    expect(source).not.toMatch(/Drag-and-Drop Builder/i);
    expect(source).not.toMatch(/builds workflows visually/i);
    expect(source).not.toMatch(/Sub-5ms/i);
    expect(source).not.toMatch(/100,000 Executions/i);
    expect(source).not.toMatch(/Open Automation Portal/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no automation SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/vaultautomation has no VaultAutomation catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No automation SKU; dual-control and retainers/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/vaultautomation-dual-control-and-retainers/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/vaultautomation/);
  });

  it('describes VaultChat as portal tickets and assistants, not a team-chat fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/vaultchat/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/support/);
    expect(source).toMatch(/\/docs\/ai-agent/);
    expect(source).toMatch(/create_ticket/);
    expect(source).toMatch(/website assistant/i);
    expect(source).toMatch(/portal assistant/i);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).not.toMatch(/Slack/i);
    expect(source).not.toMatch(/Jira/i);
    expect(source).not.toMatch(/GitHub/i);
    expect(source).not.toMatch(/Bitbucket/i);
    expect(source).not.toMatch(/PagerDuty/i);
    expect(source).not.toMatch(/Jenkins/i);
    expect(source).not.toMatch(/Zoom/i);
    expect(source).not.toMatch(/₹99/);
    expect(source).not.toMatch(/₹149/);
    expect(source).not.toMatch(/E2E Encrypted/i);
    expect(source).not.toMatch(/Open VaultChat Portal/i);
    expect(source).not.toMatch(/84%/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no team-chat SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/vaultchat has no VaultChat catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No chat SKU; tickets and assistants/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/vaultchat-tickets-and-assistants/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/vaultchat/);
  });

  it('describes Stream as storage and CDN inventory, not a video delivery fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/stream/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/storage-starter/);
    expect(source).toMatch(/storage-pro/);
    expect(source).toMatch(/storage-business/);
    expect(source).toMatch(/cdn-starter/);
    expect(source).toMatch(/cdn-pro/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/cloud\/storage/);
    expect(source).toMatch(/\/vaulthost\/cdn/);
    expect(source).toMatch(/MAX_OBJECT_BYTES/);
    expect(source).toMatch(/authenticated/i);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).not.toMatch(/HLS\/DASH/i);
    expect(source).not.toMatch(/RTMP/i);
    expect(source).not.toMatch(/Widevine/i);
    expect(source).not.toMatch(/FairPlay/i);
    expect(source).not.toMatch(/stream\.elsxglobal\.com/i);
    expect(source).not.toMatch(/₹1,499/);
    expect(source).not.toMatch(/₹4,999/);
    expect(source).not.toMatch(/30\+/);
    expect(source).not.toMatch(/Upload your first video/i);
    expect(source).not.toMatch(/Pay only for what you stream/i);
    expect(source).not.toMatch(/MinIO/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no video SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/stream has no Stream catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No stream SKU; storage and CDN inventory/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/stream-storage-and-cdn-inventory/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/stream/);
  });

  it('describes Images as storage and CDN inventory, not an image optimization fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/images/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/storage-starter/);
    expect(source).toMatch(/storage-pro/);
    expect(source).toMatch(/storage-business/);
    expect(source).toMatch(/cdn-starter/);
    expect(source).toMatch(/cdn-pro/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/cloud\/storage/);
    expect(source).toMatch(/\/vaulthost\/cdn/);
    expect(source).toMatch(/MAX_OBJECT_BYTES/);
    expect(source).toMatch(/authenticated/i);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).not.toMatch(/WebP/i);
    expect(source).not.toMatch(/AVIF/i);
    expect(source).not.toMatch(/images\.elsxglobal\.com/i);
    expect(source).not.toMatch(/₹699/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/60%/);
    expect(source).not.toMatch(/93%/);
    expect(source).not.toMatch(/Start optimizing images/i);
    expect(source).not.toMatch(/Smart Crop/i);
    expect(source).not.toMatch(/under 50ms/i);
    expect(source).not.toMatch(/Cloudinary/i);
    expect(source).not.toMatch(/Imgix/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no image SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/images has no Images catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No images SKU; storage and CDN inventory/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/images-storage-and-cdn-inventory/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/images/);
  });

  it('describes VaultCDN as registry policy inventory, not a live global CDN', () => {
    const source = read('app/(vaulthost)/vaulthost/cdn/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/cdn-starter/);
    expect(source).toMatch(/cdn-pro/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/cloud\/cdn/);
    expect(source).toMatch(/\/api\/cloud\/cdn/);
    expect(source).toMatch(/\/admin\/cdn/);
    expect(source).toMatch(/MAX_POLICY_ROWS/);
    expect(source).toMatch(/MAX_ORIGIN_URL/);
    expect(source).toMatch(/MIN_CACHE_TTL/);
    expect(source).toMatch(/MAX_CACHE_TTL/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/policy inventory/i);
    expect(source).toMatch(/adapter status later|Adapter later/i);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/₹1,499/);
    expect(source).not.toMatch(/₹4,999/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/CloudFront/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/live global CDN is live/i);
    expect(read('app/(vaulthost)/vaulthost/cdn/layout.tsx')).toMatch(/path="\/vaulthost\/cdn"|path: '\/vaulthost\/cdn'|metadataForServicePath\('\/vaulthost\/cdn'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/VaultCDN — origin, domain, and cache TTL inventory/);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/cdn sells cdn-starter and cdn-pro/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/cdn-policy-inventory/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/cdn-policy-inventory/);
    expect(read('lib/nav-config.ts')).toMatch(/Origin, domain, and cache TTL inventory/);
  });

  it('describes VaultWAF as registry policy inventory, not a live WAF fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/waf/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/waf-starter/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/cloud\/waf/);
    expect(source).toMatch(/\/api\/cloud\/waf/);
    expect(source).toMatch(/\/admin\/waf/);
    expect(source).toMatch(/MAX_POLICY_ROWS/);
    expect(source).toMatch(/owasp_core/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/policy inventory/i);
    expect(source).toMatch(/adapter status later|Adapter later/i);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/99\.7%/);
    expect(source).not.toMatch(/₹1,999/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/managed WAF fleet is live/i);
    expect(read('app/(vaulthost)/vaulthost/waf/layout.tsx')).toMatch(/path="\/vaulthost\/waf"|path: '\/vaulthost\/waf'|metadataForServicePath\('\/vaulthost\/waf'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/VaultWAF — detect or block policy inventory/);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/waf sells waf-starter/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/waf-policy-inventory/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/waf-policy-inventory/);
    expect(read('lib/nav-config.ts')).toMatch(/Detect or block policy inventory/);
  });

  it('describes onion hosting as staff-recorded hostname inventory, not a live hidden-service network', () => {
    const source = read('app/(vaulthost)/vaulthost/onion/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/onion-hosting-starter/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/cloud\/onion/);
    expect(source).toMatch(/\/api\/cloud\/onion/);
    expect(source).toMatch(/\/admin\/onion/);
    expect(source).toMatch(/MAX_OPEN_MAPPINGS/);
    expect(source).toMatch(/MAX_LIST_ROWS/);
    expect(source).toMatch(/pending_manual/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/hostname inventory/i);
    expect(source).toMatch(/staff record/i);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/credentials appear/i);
    expect(source).not.toMatch(/₹999/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/live hidden-service network is live/i);
    expect(read('app/(vaulthost)/vaulthost/onion/layout.tsx')).toMatch(/path="\/vaulthost\/onion"|path: '\/vaulthost\/onion'|metadataForServicePath\('\/vaulthost\/onion'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Onion hosting — staff-recorded hostname inventory/);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/Status and credentials appear on the account when ready/);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/onion sells onion-hosting-starter/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/onion-hostname-inventory/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/onion-hostname-inventory/);
    expect(read('lib/nav-config.ts')).toMatch(/Staff-recorded hostname inventory/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/onion/);
  });

  it('describes Daily Backup Retainer as staff-scoped inventory, not a snapshot fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/backup/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/backup-daily/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/support/);
    expect(source).toMatch(/\/api\/cloud\/vps/);
    expect(source).toMatch(/\/api\/portal\/server-action/);
    expect(source).toMatch(/backup_snapshots/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/staff-scoped/i);
    expect(source).toMatch(/platform database dump|nightly platform/i);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/₹499/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/daily snapshot fleet is live/i);
    expect(read('app/(vaulthost)/vaulthost/backup/layout.tsx')).toMatch(/metadataForServicePath\('\/vaulthost\/backup'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Daily Backup Retainer — staff-scoped account product/);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/backup sells backup-daily/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/backup-retainer-inventory/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/backup-retainer-inventory/);
    expect(read('lib/nav-config.ts')).toMatch(/Staff-scoped retainer; no snapshot fleet/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/backup/);
    expect(read('app/(vaulthost)/vaulthost/addons/backups/page.tsx')).not.toMatch(/PLAN\?\.features/);
  });

  it('describes the reseller office as staff-authorized inventory, not a public wholesale program', () => {
    const source = read('app/(vaulthost)/vaulthost/reseller/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/reseller-hosting-starter/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/reseller/);
    expect(source).toMatch(/\/api\/reseller\/console/);
    expect(source).toMatch(/\/api\/v1\/reseller/);
    expect(source).toMatch(/\/partners/);
    expect(source).toMatch(/\/portal\/organization/);
    expect(source).toMatch(/\/portal\/referrals/);
    expect(source).toMatch(/\/portal\/partners\/settings/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/staff authorize/i);
    expect(source).toMatch(/list.price|list prices/i);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/₹2,999/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/cPanel/i);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/20%/);
    expect(source).not.toMatch(/sell VaultHost under your brand/i);
    expect(read('app/(vaulthost)/vaulthost/reseller/layout.tsx')).toMatch(/metadataForServicePath\('\/vaulthost\/reseller'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Reseller office — authorized partner inventory/);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/keep wholesale terms private/);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/reseller sells reseller-hosting-starter/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/reseller-office-inventory/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/reseller-office-inventory/);
    expect(read('lib/nav-config.ts')).toMatch(/Staff-authorized office/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/reseller/);
  });

  it('describes /vaulthost/partner-api as hashed reseller HTTP after staff authorize', () => {
    const source = read('app/(vaulthost)/vaulthost/partner-api/page.tsx');
    expect(source).toMatch(/\/api\/v1\/reseller/);
    expect(source).toMatch(/Idempotency-Key/);
    expect(source).toMatch(/spend cap/i);
    expect(source).toMatch(/staff authorize/i);
    expect(source).toMatch(/list.price|list prices/i);
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/reseller-hosting-starter/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/getPlan/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/\/partners/);
    expect(source).toMatch(/\/vaulthost\/reseller/);
    expect(source).toMatch(/\/docs\/partner/);
    expect(source).toMatch(/link_customer/);
    expect(source).toMatch(/order_create/);
    expect(source).toMatch(/hashed/i);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).toMatch(/PCI-DSS compliant payment processing via Razorpay/);
    expect(source).not.toMatch(/Industry-grade/);
    expect(source).not.toMatch(/partner control plane/i);
    expect(source).not.toMatch(/dual-track ledger/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/ISO 27001 Certified/);
    expect(read('app/(vaulthost)/vaulthost/partner-api/layout.tsx')).toMatch(/metadataForServicePath\('\/vaulthost\/partner-api'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Partner API — reseller HTTP after staff authorize/);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/Reseller and partner HTTP API reference/);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/partner-api is the short public HTTP landing/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/reseller-api-keys/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/\/vaulthost\/partner-api/);
    expect(read('lib/nav-config.ts')).toMatch(/Hashed keys after staff authorize/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/partner-api/);
  });

  it('describes retainers as staff-hour SKUs and a portal ledger, not a 24/7 desk', () => {
    const source = read('app/(vaulthost)/vaulthost/retainers/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/backup-daily/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/retainers/);
    expect(source).toMatch(/\/api\/portal\/retainers/);
    expect(source).toMatch(/\/portal\/support/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/staff burn|Staff burn|Staff record/i);
    expect(source).toMatch(/24\/7/);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/₹999/);
    expect(source).not.toMatch(/₹2,499/);
    expect(source).not.toMatch(/₹4,999/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/Slack/i);
    expect(source).not.toMatch(/WhatsApp/i);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/hours are ready when/i);
    expect(read('app/(vaulthost)/vaulthost/retainers/layout.tsx')).toMatch(/metadataForServicePath\('\/vaulthost\/retainers'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Staff-hour retainers — registry SKUs and portal ledger/);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/Engineering hours, ready when your account needs them/);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/retainers sells retainer-support-starter/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/retainer-hour-inventory/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/retainer-hour-inventory/);
    expect(read('lib/nav-config.ts')).toMatch(/Staff-hour SKUs; portal ledger/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/retainers/);
  });

  it('describes deal rooms as signed-in notes and storage files, not a VDR fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/deal-room/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/vdr-coneshare-starter/);
    expect(source).toMatch(/storage-starter/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/deal-room/);
    expect(source).toMatch(/\/api\/deal-room/);
    expect(source).toMatch(/\/portal\/cloud\/storage/);
    expect(source).toMatch(/\/portal\/support/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/MAX_OBJECT_BYTES|MAX_MB/);
    expect(source).toMatch(/watermark/i);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/₹2,499/);
    expect(source.replace(/vdr-coneshare-starter/g, '')).not.toMatch(/coneshare/i);
    expect(source).not.toMatch(/DocSend/i);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(read('app/(vaulthost)/vaulthost/deal-room/layout.tsx')).toMatch(/metadataForServicePath\('\/vaulthost\/deal-room'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Deal rooms — signed-in notes, invites, and account files/);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/Add VaultVDR when needed/);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/deal-room describes signed-in rooms/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/deal-room-notes-and-storage/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/deal-room-notes-and-storage/);
    expect(read('lib/nav-config.ts')).toMatch(/Signed-in notes; files on storage/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/deal-room/);
  });

  it('describes the VaultHost /vaulthost/services hub as grouped shipped landings, not a catalog stub', () => {
    const source = read('app/(vaulthost)/vaulthost/services/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/vps-nano/);
    expect(source).toMatch(/workers-starter/);
    expect(source).toMatch(/storage-starter/);
    expect(source).toMatch(/waf-starter/);
    expect(source).toMatch(/vdr-coneshare-starter/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/INR|GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/\/vaulthost\/vps\//);
    expect(source).toMatch(/\/vaulthost\/workers\//);
    expect(source).toMatch(/\/vaulthost\/pages\//);
    expect(source).toMatch(/\/vaulthost\/storage\//);
    expect(source).toMatch(/\/vaulthost\/cdn\//);
    expect(source).toMatch(/\/vaulthost\/waf\//);
    expect(source).toMatch(/\/vaulthost\/deal-room\//);
    expect(source).toMatch(/\/vaulthost\/retainers\//);
    expect(source).toMatch(/Worker inventory; runtime on the desk/);
    expect(source).toMatch(/Project inventory; queued deploy/);
    expect(source).toMatch(/Account file store on this deployment/);
    expect(source).toMatch(/Origin, domain, and cache TTL inventory/);
    expect(source).toMatch(/Detect or block policy inventory/);
    expect(source).toMatch(/Signed-in notes; files on storage/);
    expect(source).toMatch(/Staff-hour SKUs; portal ledger/);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).toMatch(/PCI-DSS compliant payment processing via Razorpay/);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/Every VaultHost product, in one catalog/);
    expect(source).not.toMatch(/ISO 27001 Certified/);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(read('app/(vaulthost)/vaulthost/services/layout.tsx')).toMatch(/metadataForServicePath\('\/vaulthost\/services'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/VaultHost services — shipped landings, INR checkout, inventory desks/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/GST extra/i);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/GST is extra/i);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/GST at checkout/i);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/Checkout is INR plus GST/i);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/INR plus GST/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/India reseller records require GSTIN/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/GST\/TDS payouts/);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/Every VaultHost product, in one catalog/);
    expect(read('public/llms.txt')).toMatch(/Services hub: \/vaulthost\/services is the public catalog of shipped VaultHost landings/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/vaulthost-services-hub-shipped-landings/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/vaulthost-services-hub-shipped-landings/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/CATALOG_TAX_NOTE/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(read('lib/content/kb-steps.ts')).not.toMatch(/GST extra/i);
    expect(read('lib/content/kb-steps.ts')).not.toMatch(/GST is extra/i);
    expect(read('lib/content/kb-steps.ts')).not.toMatch(/GST at checkout/i);
    expect(read('lib/content/kb-steps.ts')).not.toMatch(/INR plus GST/i);
    expect(read('lib/nav-config.ts')).toMatch(/Grouped shipped landings/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/services/);
  });

  it('describes /sops as a shipped operating-procedure index, not a catalog stub', () => {
    const source = read('app/(marketing)/sops/page.tsx');
    expect(source).toMatch(/who runs the work/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/sops\//);
    expect(source).toMatch(/\/portal\/support\//);
    expect(source).toMatch(/\/vaulthost\/dns\//);
    expect(source).toMatch(/\/vaulthost\/backup\//);
    expect(source).toMatch(/\/vaulthost\/retainers\//);
    expect(source).toMatch(/\/vaulthost\/reseller\//);
    expect(source).toMatch(/backup-daily/);
    expect(source).toMatch(/staff-managed/i);
    expect(source).toMatch(/nightly/i);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).toMatch(/PCI-DSS compliant payment processing via Razorpay/);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/Clear procedures for buying, onboarding, and running VaultHost/);
    expect(source).not.toMatch(/ISO 27001 Certified/);
    expect(source).not.toMatch(/api-gw:8000/);
    expect(source).not.toMatch(/supabase-db:5432/);
    expect(source).not.toMatch(/POSTGRES_PASSWORD/);
    expect(source).not.toMatch(/GoTrue/);
    expect(source).not.toMatch(/PostgREST/);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/24\/7 operations floor is published/);
    expect(read('app/(marketing)/sops/layout.tsx')).toMatch(/metadataForServicePath\('\/sops'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Operating procedures — customer, partner, and staff runbooks/);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/Clear procedures for buying, onboarding, and running VaultHost/);
    expect(read('public/llms.txt')).toMatch(/Operating procedures: \/sops indexes shipped customer, authorized-partner, and staff procedures/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/public-sops-operating-index/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/public-sops-operating-index/);
    expect(read('lib/nav-config.ts')).toMatch(/Customer, partner, and staff procedures/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/sops/);
  });

  it('describes /partners as apply-then-staff-authorize, not a public wholesale program', () => {
    const source = read('app/(marketing)/partners/page.tsx');
    const programs = read('lib/partners/programs.ts');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/reseller-hosting-starter/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/api\/partners\/apply/);
    expect(source).toMatch(/\/portal\/reseller/);
    expect(source).toMatch(/\/r\/\[slug\]/);
    expect(source).toMatch(/GSTIN/);
    expect(source).toMatch(/staff authorize/i);
    expect(source).toMatch(/list.price|list prices/i);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).toMatch(/PCI-DSS compliant payment processing via Razorpay/);
    expect(source).not.toMatch(/agreed wholesale terms/);
    expect(source).not.toMatch(/Reseller & white-label/);
    expect(source).not.toMatch(/20%/);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/cPanel/i);
    expect(programs).not.toMatch(/agreed wholesale terms/);
    expect(programs).not.toMatch(/Wholesale margin set per account/);
    expect(programs).not.toMatch(/Reseller & white-label/);
    expect(programs).toMatch(/staff authorize/i);
    expect(programs).toMatch(/list prices/i);
    expect(read('app/(marketing)/partners/layout.tsx')).toMatch(/metadataForServicePath\('\/partners'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Partner programs — apply, then staff authorize/);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/agreed wholesale terms/);
    expect(read('public/llms.txt')).toMatch(/Partners: \/partners takes reseller, infrastructure, and delivery applications/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/partner-apply-staff-authorize/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/partner-apply-staff-authorize/);
    expect(read('lib/nav-config.ts')).toMatch(/Apply, then staff authorize/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/partners/);
  });

  it('describes /manuals as a shipped product-manual index, not a catalog stub', () => {
    const source = read('app/(marketing)/manuals/page.tsx');
    expect(source).toMatch(/how to use shipped products/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/vaulthost\/kb\//);
    expect(source).toMatch(/\/portal\/support\//);
    expect(source).toMatch(/\/vaulthost\/dns\//);
    expect(source).toMatch(/\/vaulthost\/storage\//);
    expect(source).toMatch(/\/vaulthost\/cloud\//);
    expect(source).toMatch(/\/sops\//);
    expect(source).toMatch(/backup-daily/);
    expect(source).toMatch(/staff-managed/i);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).toMatch(/PCI-DSS compliant payment processing via Razorpay/);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/Manuals for every VaultHost product and API/);
    expect(source).not.toMatch(/Service manuals/);
    expect(source).not.toMatch(/ISO 27001 Certified/);
    expect(source).not.toMatch(/api-gw:8000/);
    expect(source).not.toMatch(/supabase-db:5432/);
    expect(source).not.toMatch(/POSTGRES_PASSWORD/);
    expect(source).not.toMatch(/GoTrue/);
    expect(source).not.toMatch(/PostgREST/);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/S3-compatible/);
    expect(source).not.toMatch(/24\/7 operations floor is published/);
    expect(read('app/(marketing)/manuals/layout.tsx')).toMatch(/metadataForServicePath\('\/manuals'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Product manuals — how to use shipped VaultHost desks/);
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/Manuals for every VaultHost product and API/);
    expect(read('public/llms.txt')).toMatch(/Product manuals: \/manuals indexes how to use shipped products/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/public-manuals-product-index/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/public-manuals-product-index/);
    expect(read('lib/nav-config.ts')).toMatch(/How to use shipped products/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/manuals/);
  });

  it('describes Bot Management as WAF policy inventory, not a live bot fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/bot-management/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/waf-starter/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/cloud\/waf/);
    expect(source).toMatch(/\/api\/cloud\/waf/);
    expect(source).toMatch(/\/vaulthost\/waf/);
    expect(source).toMatch(/\/vaulthost\/ddos/);
    expect(source).toMatch(/MAX_POLICY_ROWS/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/no Bot Management catalog SKU|No Bot Management catalog SKU/i);
    expect(source).not.toMatch(/99\.7%/);
    expect(source).not.toMatch(/0\.01%/);
    expect(source).not.toMatch(/50\+/);
    expect(source).not.toMatch(/₹999/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/Googlebot/i);
    expect(source).not.toMatch(/Bingbot/i);
    expect(source).not.toMatch(/JA3/);
    expect(source).not.toMatch(/Enable bot protection/i);
    expect(source).not.toMatch(/Machine learning-powered/i);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no bot SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/bot-management has no Bot Management catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No bot SKU; WAF policy inventory/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/bot-management-waf-inventory/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/bot-management/);
  });

  it('describes Load Balancer as hosting and CDN inventory, not a live traffic plane', () => {
    const source = read('app/(vaulthost)/vaulthost/load-balancer/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/cdn-starter/);
    expect(source).toMatch(/cdn-pro/);
    expect(source).toMatch(/vps-standard/);
    expect(source).toMatch(/tunnel-starter/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/cloud\/cdn/);
    expect(source).toMatch(/\/api\/cloud\/cdn/);
    expect(source).toMatch(/\/vaulthost\/cdn/);
    expect(source).toMatch(/MAX_POLICY_ROWS/);
    expect(source).toMatch(/MAX_ORIGIN_URL/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/no Load Balancer catalog SKU|No Load Balancer catalog SKU/i);
    expect(source).not.toMatch(/<1s/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/₹499/);
    expect(source).not.toMatch(/₹1,999/);
    expect(source).not.toMatch(/Geo-Steering/i);
    expect(source).not.toMatch(/Global Scale/i);
    expect(source).not.toMatch(/Create a load balancer/i);
    expect(source).not.toMatch(/L4 \+ L7/);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no balancer SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/load-balancer has no Load Balancer catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No LB SKU; hosting and CDN inventory/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/load-balancer-cdn-and-hosting-inventory/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/load-balancer/);
  });

  it('describes Zero Trust as session and org IAM, not a live identity proxy', () => {
    const source = read('app/(vaulthost)/vaulthost/zero-trust/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/waf-starter/);
    expect(source).toMatch(/onion-hosting-starter/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/login/);
    expect(source).toMatch(/\/portal\/profile/);
    expect(source).toMatch(/\/portal\/organization/);
    expect(source).toMatch(/\/api\/portal\/organizations/);
    expect(source).toMatch(/\/portal\/cloud\/waf/);
    expect(source).toMatch(/\/portal\/cloud\/onion/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/no Zero Trust catalog SKU|No Zero Trust catalog SKU/i);
    expect(source).not.toMatch(/Replace Your VPN/i);
    expect(source).not.toMatch(/VaultWARP/);
    expect(source).not.toMatch(/VaultAccess/);
    expect(source).not.toMatch(/VaultGateway/);
    expect(source).not.toMatch(/device posture/i);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/₹149/);
    expect(source).not.toMatch(/\bOkta\b/);
    expect(source).not.toMatch(/Google Workspace/);
    expect(source).not.toMatch(/Azure AD/);
    expect(source).not.toMatch(/100%/);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no access SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/zero-trust has no Zero Trust catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No ZT SKU; session, MFA, and org IAM/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/zero-trust-session-and-org-iam/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/zero-trust/);
  });

  it('describes Vectorize as AI Gateway chat and managed-db inventory, not a live vector plane', () => {
    const source = read('app/(vaulthost)/vaulthost/vectorize/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/ai-gateway-starter/);
    expect(source).toMatch(/ai-gateway-pro/);
    expect(source).toMatch(/db-starter/);
    expect(source).toMatch(/db-pro/);
    expect(source).toMatch(/db-enterprise/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/AI_PORTAL_PATH/);
    expect(source).toMatch(/AI_PUBLIC_CHAT_PATH/);
    expect(source).toMatch(/AI_SESSION_API/);
    expect(source).toMatch(/AI_KEY_SCOPE/);
    expect(source).toMatch(/\/portal\/cloud\/database/);
    expect(source).toMatch(/QUERY_RUNNER_ABSENT/);
    expect(source).toMatch(/501/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/no Vectorize catalog SKU|No Vectorize catalog SKU/i);
    expect(source).not.toMatch(/<5ms/);
    expect(source).not.toMatch(/100M\+/);
    expect(source).not.toMatch(/HNSW/);
    expect(source).not.toMatch(/CLIP/);
    expect(source).not.toMatch(/RAG Pipelines/i);
    expect(source).not.toMatch(/vectorize\.upsert/);
    expect(source).not.toMatch(/VaultVectorize/);
    expect(source).not.toMatch(/₹299/);
    expect(source).not.toMatch(/₹5,650/);
    expect(source).not.toMatch(/₹14,900/);
    expect(source).not.toMatch(/Pinecone/i);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/pgvector/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no vector SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/vectorize has no Vectorize catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No vector SKU; AI Gateway and DB inventory/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/vectorize-no-vector-sku/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/vectorize/);
  });

  it('describes VaultBase as managed-db inventory, not a live customer backend', () => {
    const source = read('app/(vaulthost)/vaulthost/managed-supabase/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/db-starter/);
    expect(source).toMatch(/db-pro/);
    expect(source).toMatch(/db-enterprise/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/cloud\/database/);
    expect(source).toMatch(/\/api\/cloud\/managed-db/);
    expect(source).toMatch(/QUERY_RUNNER_ABSENT/);
    expect(source).toMatch(/501/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/no VaultBase catalog SKU|No VaultBase catalog SKU|No VaultBase SKU/i);
    expect(source).not.toMatch(/Postgres 16/);
    expect(source).not.toMatch(/pgvector/i);
    expect(source).not.toMatch(/Edge Functions/);
    expect(source).not.toMatch(/PostgREST/);
    expect(source).not.toMatch(/GoTrue/);
    expect(source).not.toMatch(/₹999/);
    expect(source).not.toMatch(/₹3,999/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/99\.9%/);
    expect(source).not.toMatch(/99\.99%/);
    expect(source).not.toMatch(/10,000\+/);
    expect(source).not.toMatch(/Sub-10ms/i);
    expect(source).not.toMatch(/PITR/);
    expect(source).not.toMatch(/PgBouncer/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no VaultBase SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/managed-supabase has no VaultBase catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No VaultBase SKU; managed-db inventory/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/vaultbase-no-baas-sku/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/managed-supabase/);
  });

  it('describes Migration as destination hosting and a staff conversation, not a copy plane', () => {
    const source = read('app/(vaulthost)/vaulthost/migration/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/shared-starter/);
    expect(source).toMatch(/wordpress-managed/);
    expect(source).toMatch(/vps-standard/);
    expect(source).toMatch(/dns-starter/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/api\/portal\/contact/);
    expect(source).toMatch(/\/portal\/cloud\/dns/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/no migration catalog SKU|No Migration catalog SKU|No migration SKU/i);
    expect(source).not.toMatch(/Free White-Glove/i);
    expect(source).not.toMatch(/zero downtime/i);
    expect(source).not.toMatch(/500\+/);
    expect(source).not.toMatch(/100%/);
    expect(source).not.toMatch(/24-48/);
    expect(source).not.toMatch(/dual-DNS strategy/i);
    expect(source).not.toMatch(/cPanel/i);
    expect(source).not.toMatch(/Hostinger/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/within 2 hours/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no migration SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/migration has no migration catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No migration SKU; host then staff conversation/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/migration-no-sku/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/migration/);
  });

  it('describes the ELSxGlobal services migration landing as destination hosting, not a downtime guarantee', () => {
    const source = read('app/(marketing)/services/cloud-devops/migration/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/shared-starter/);
    expect(source).toMatch(/wordpress-managed/);
    expect(source).toMatch(/vps-standard/);
    expect(source).toMatch(/dns-starter/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/api\/portal\/contact/);
    expect(source).toMatch(/\/portal\/cloud\/dns/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/no migration catalog SKU|No Migration catalog SKU|No migration SKU/i);
    expect(source).not.toMatch(/Zero Downtime/i);
    expect(source).not.toMatch(/Free Cloud Readiness/i);
    expect(source).not.toMatch(/Salesforce/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/\bAzure\b/);
    expect(source).not.toMatch(/\bGCP\b/);
    expect(source).not.toMatch(/2-4 Weeks/);
    expect(source).not.toMatch(/automated scanning/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/\/services\/cloud-devops\/migration/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no migration SKU; host then staff conversation/i);
    expect(read('public/llms.txt')).toMatch(/\/services\/cloud-devops\/migration is the ELSxGlobal bookmark/i);
    expect(read('lib/nav-config.ts')).toMatch(/href: '\/services\/cloud-devops\/migration', desc: 'No migration SKU; host then staff conversation'/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/\/services\/cloud-devops\/migration/);
    expect(read('app/(marketing)/cloud/page.tsx')).not.toMatch(/zero downtime strategies/i);
    expect(
      (read('lib/data/service-deep.ts').split("'migration':")[1] || '').split("'cybersecurity':")[0]
    ).not.toMatch(/zero downtime/i);
  });

  it('describes the ELSxGlobal services kubernetes landing as namespace inventory, not a live cluster', () => {
    const source = read('app/(marketing)/services/cloud-devops/kubernetes/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/containers-starter/);
    expect(source).toMatch(/containers-pro/);
    expect(source).toMatch(/vps-standard/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/api\/portal\/contact/);
    expect(source).toMatch(/\/portal\/cloud\/containers/);
    expect(source).toMatch(/\/api\/cloud\/containers/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/no live cluster fleet|No live cluster fleet/i);
    expect(source).toMatch(/namespace inventory/i);
    expect(source).not.toMatch(/Managed Kubernetes/i);
    expect(source).not.toMatch(/Istio/i);
    expect(source).not.toMatch(/ArgoCD/i);
    expect(source).not.toMatch(/\bEKS\b/);
    expect(source).not.toMatch(/\bGKE\b/);
    expect(source).not.toMatch(/\bAKS\b/);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/\bAzure\b/);
    expect(source).not.toMatch(/\bGCP\b/);
    expect(source).not.toMatch(/99\.99%/);
    expect(source).not.toMatch(/HashiCorp/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/\/services\/cloud-devops\/kubernetes/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/namespace inventory; no live cluster/i);
    expect(read('public/llms.txt')).toMatch(/\/services\/cloud-devops\/kubernetes is the ELSxGlobal bookmark/i);
    expect(read('lib/nav-config.ts')).toMatch(/href: '\/services\/cloud-devops\/kubernetes', desc: 'Namespace inventory; no live cluster'/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/kubernetes-namespace-inventory/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/\/services\/cloud-devops\/kubernetes/);
    expect(read('app/(marketing)/cloud/page.tsx')).not.toMatch(/highly resilient, auto-scaling containerized environments/i);
    expect(
      (read('lib/data/service-deep.ts').split("'kubernetes':")[1] || '').split("'migration':")[0]
    ).not.toMatch(/Managed K8s/i);
    expect(
      (read('lib/data/service-deep.ts').split("'kubernetes':")[1] || '').split("'migration':")[0]
    ).not.toMatch(/\bEKS\b/);
    expect(read('lib/data/service-deep.ts')).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(read('lib/data/service-deep.ts')).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(read('lib/data/service-deep.ts')).not.toMatch(/GST extra/i);
    expect(read('lib/data/service-deep.ts')).not.toMatch(/GST is extra/i);
    expect(read('lib/data/service-deep.ts')).not.toMatch(/GST at checkout/i);
    expect(read('lib/data/service-deep.ts')).not.toMatch(/Checkout is INR plus GST/i);
    expect(read('lib/data/service-deep.ts')).toMatch(/GST portals/);
  });

  it('describes the ELSxGlobal services cybersecurity landing as WAF policy and tickets, not a 24/7 SOC', () => {
    const source = read('app/(marketing)/services/cloud-devops/cybersecurity/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/waf-starter/);
    expect(source).toMatch(/onion-hosting-starter/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/api\/portal\/contact/);
    expect(source).toMatch(/\/portal\/cloud\/waf/);
    expect(source).toMatch(/\/api\/cloud\/waf/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/no 24\/7 SOC|No 24\/7 SOC/i);
    expect(source).toMatch(/policy inventory/i);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).not.toMatch(/24\/7 SOC, we safeguard/i);
    expect(source).not.toMatch(/Schedule a Security Audit/i);
    expect(source).not.toMatch(/penetration testing for web/i);
    expect(source).not.toMatch(/SOC 2 Type I\/II/);
    expect(source).not.toMatch(/ISO 27001 Certified/);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/\bAzure\b/);
    expect(source).not.toMatch(/\bGCP\b/);
    expect(source).not.toMatch(/500\+/);
    expect(source).not.toMatch(/98%/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/\/services\/cloud-devops\/cybersecurity/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/WAF policy and incident tickets; no 24\/7 SOC/i);
    expect(read('public/llms.txt')).toMatch(/\/services\/cloud-devops\/cybersecurity is the ELSxGlobal bookmark/i);
    expect(read('lib/nav-config.ts')).toMatch(/href: '\/services\/cloud-devops\/cybersecurity', desc: 'WAF policy and tickets; no 24\/7 SOC'/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/cybersecurity-policy-tickets/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/\/services\/cloud-devops\/cybersecurity/);
    expect(read('app/(marketing)/cloud/page.tsx')).toMatch(/No 24\/7 SOC SKU/);
    expect(
      (read('lib/data/service-deep.ts').split("'cybersecurity':")[1] || '').split("'sap-integration':")[0]
    ).not.toMatch(/500\+/);
    expect(
      (read('lib/data/service-deep.ts').split("'cybersecurity':")[1] || '').split("'sap-integration':")[0]
    ).not.toMatch(/\bAWS\b/);
    expect(
      (read('lib/data/service-deep.ts').split("'cybersecurity':")[1] || '').split("'sap-integration':")[0]
    ).not.toMatch(/Penetration Testing/);
  });

  it('describes the ELSxGlobal /cybersecurity hub as shipped security desks, not pentest or SOC', () => {
    const source = read('app/(marketing)/cybersecurity/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/waf-starter/);
    expect(source).toMatch(/onion-hosting-starter/);
    expect(source).toMatch(/retainer-devops|getActivePlans\('retainer'\)/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/getPlan/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/api\/portal\/contact/);
    expect(source).toMatch(/\/portal\/cloud\/waf/);
    expect(source).toMatch(/\/api\/cloud\/waf/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/no 24\/7 SOC|No 24\/7 SOC/i);
    expect(source).toMatch(/policy inventory/i);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).toMatch(/\/services\/cloud-devops\/cybersecurity/);
    expect(source).toMatch(/\/vaulthost\/waf/);
    expect(source).toMatch(/\/vaulthost\/ddos/);
    expect(source).toMatch(/\/vaulthost\/zero-trust/);
    expect(source).toMatch(/\/vaulthost\/security/);
    expect(source).not.toMatch(/penetration testing Mumbai/i);
    expect(source).not.toMatch(/SOC services/i);
    expect(source).not.toMatch(/Schedule a Security Audit/i);
    expect(source).not.toMatch(/SOC 2 Type I\/II/);
    expect(source).not.toMatch(/ISO 27001 Certified/);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/\bAzure\b/);
    expect(source).not.toMatch(/\bGCP\b/);
    expect(source).not.toMatch(/500\+/);
    expect(source).not.toMatch(/98%/);
    expect(read('app/(marketing)/cybersecurity/layout.tsx')).toMatch(/path: '\/cybersecurity'/);
    expect(read('lib/seo.ts')).toMatch(/Cybersecurity hub — WAF policy, session IAM, and incident tickets/);
    expect(read('lib/seo.ts')).not.toMatch(/penetration testing Mumbai/);
    expect(read('lib/seo.ts')).not.toMatch(/SOC services/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Cybersecurity hub — WAF policy, session IAM, and incident tickets/);
    expect(read('public/llms.txt')).toMatch(/ELSxGlobal cybersecurity hub: \/cybersecurity maps the same shipped desks/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/cybersecurity-hub-shipped-desks/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/hub at \/cybersecurity maps shipped security desks/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/cybersecurity-hub-shipped-desks/);
    expect(read('app/(marketing)/[...slug]/page.tsx')).not.toMatch(/'cybersecurity':/);
  });

  it('describes the VaultHost /vaulthost/security hub as shipped desks, not a SOC or WAF fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/security/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/waf-starter/);
    expect(source).toMatch(/onion-hosting-starter/);
    expect(source).toMatch(/retainer-support-starter/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/api\/portal\/contact/);
    expect(source).toMatch(/\/portal\/cloud\/waf/);
    expect(source).toMatch(/\/api\/cloud\/waf/);
    expect(source).toMatch(/\/admin\/waf/);
    expect(source).toMatch(/\/portal\/profile/);
    expect(source).toMatch(/\/portal\/organization/);
    expect(source).toMatch(/\/portal\/support/);
    expect(source).toMatch(/\/portal\/cloud\/onion/);
    expect(source).toMatch(/\/vaulthost\/waf/);
    expect(source).toMatch(/\/vaulthost\/zero-trust/);
    expect(source).toMatch(/\/vaulthost\/ddos/);
    expect(source).toMatch(/\/vaulthost\/bot-management/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).toMatch(/PCI-DSS compliant payment processing via Razorpay/);
    expect(source).toMatch(/no 24\/7 SOC|No SOC/i);
    expect(source).toMatch(/policy inventory/i);
    expect(source).not.toMatch(/CatalogPage/);
    expect(source).not.toMatch(/ProductPricingSection/);
    expect(source).not.toMatch(/ISO 27001 Certified/);
    expect(source).not.toMatch(/1\.2B\+/);
    expect(source).not.toMatch(/99\.97%/);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/managed WAF fleet is live/i);
    expect(read('app/(vaulthost)/vaulthost/security/layout.tsx')).toMatch(/metadataForServicePath\('\/vaulthost\/security'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Security hub — shipped desks; ISO 27001-aligned/);
    expect(read('public/llms.txt')).toMatch(/VaultHost security hub: \/vaulthost\/security maps shipped desks/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/vaulthost-security-hub-shipped-desks/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/vaulthost-security-hub-shipped-desks/);
    expect(read('lib/nav-config.ts')).toMatch(/Shipped desks; ISO 27001-aligned/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/security/);
  });

  it('describes the ELSxGlobal /cloud hub as shipped hosting and inventory, not a hyperscaler catalog', () => {
    const source = read('app/(marketing)/cloud/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/vps-standard/);
    expect(source).toMatch(/db-starter/);
    expect(source).toMatch(/storage-starter/);
    expect(source).toMatch(/dns-starter/);
    expect(source).toMatch(/waf-starter/);
    expect(source).toMatch(/cdn-starter/);
    expect(source).toMatch(/containers-starter/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/MAX_OBJECT_BYTES/);
    expect(source).toMatch(/10 MB|MAX_MB/);
    expect(source).toMatch(/\/portal\/cloud\/database/);
    expect(source).toMatch(/\/portal\/cloud\/storage/);
    expect(source).toMatch(/\/portal\/cloud\/dns/);
    expect(source).toMatch(/\/portal\/cloud\/waf/);
    expect(source).toMatch(/\/portal\/cloud\/cdn/);
    expect(source).toMatch(/\/portal\/cloud\/containers/);
    expect(source).toMatch(/No migration SKU/);
    expect(source).toMatch(/Namespace inventory on VaultContainers/);
    expect(source).toMatch(/No 24\/7 SOC SKU/);
    expect(source).toMatch(/staff credential/i);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).not.toMatch(/99\.99%/);
    expect(source).not.toMatch(/24\/7 NOC Monitoring/i);
    expect(source).not.toMatch(/35%/);
    expect(source).not.toMatch(/Never Sleeps/i);
    expect(source).not.toMatch(/Supported Cloud Providers/i);
    expect(source).not.toMatch(/Audit my infrastructure/i);
    expect(source).not.toMatch(/Automated testing and deployment workflows/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/\bAzure\b/);
    expect(source).not.toMatch(/\bGCP\b/);
    expect(source).not.toMatch(/DigitalOcean/);
    expect(source).not.toMatch(/Cloudflare/);
    expect(source).not.toMatch(/ISO 27001 Certified/);
    expect(read('app/(marketing)/cloud/layout.tsx')).toMatch(/path: '\/cloud'/);
    expect(read('lib/seo.ts')).toMatch(/Cloud hub — hosting, inventory desks, tickets, and retainers/);
    expect(read('lib/seo.ts')).not.toMatch(/AWS consulting Mumbai/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Cloud hub — hosting, inventory desks, tickets, and retainers/);
    expect(read('public/llms.txt')).toMatch(/ELSxGlobal cloud hub: \/cloud maps shipped VaultHost hosting SKUs/i);
    expect(read('lib/nav-config.ts')).toMatch(/href: '\/cloud', desc: 'Hosting and inventory desks'/);
    expect(read('lib/nav-config.ts')).not.toMatch(/AWS, Azure, GCP/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/cloud-hub-shipped-desks/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/hub at \/cloud maps shipped VaultHost hosting SKUs/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(read('lib/content/kb-articles.ts')).not.toMatch(/GST extra/i);
    expect(read('lib/content/kb-articles.ts')).not.toMatch(/GST is extra/i);
    expect(read('lib/content/kb-articles.ts')).not.toMatch(/GST at checkout/i);
    expect(read('lib/content/kb-articles.ts')).not.toMatch(/Checkout is INR plus GST/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/India reseller records require GSTIN/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/GST\/TDS payout records/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/gst-invoices-indian-enterprises/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/cloud-hub-shipped-desks/);
  });

  it('describes Edge as a hub of child inventory desks, not a live global fabric', () => {
    const source = read('app/(vaulthost)/vaulthost/edge/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/cdn-starter/);
    expect(source).toMatch(/cdn-pro/);
    expect(source).toMatch(/waf-starter/);
    expect(source).toMatch(/workers-starter/);
    expect(source).toMatch(/pages-starter/);
    expect(source).toMatch(/dns-starter/);
    expect(source).toMatch(/kv-starter/);
    expect(source).toMatch(/tunnel-starter/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).toMatch(/getPlan/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/portal\/cloud\/cdn/);
    expect(source).toMatch(/\/api\/cloud\/cdn/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/listOffices/);
    expect(source).toMatch(/edge_locations/);
    expect(source).toMatch(/no Edge catalog SKU|No Edge catalog SKU|No Edge SKU/i);
    expect(source).not.toMatch(/300\+/);
    expect(source).not.toMatch(/38\+/);
    expect(source).not.toMatch(/99\.999%/);
    expect(source).not.toMatch(/65%/);
    expect(source).not.toMatch(/95%/);
    expect(source).not.toMatch(/Live Anycast Propagation/i);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no Edge SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/edge has no Edge catalog SKU/i);
    expect(read('lib/content/kb-articles.ts')).toMatch(/edge-no-global-sku/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/edge/);
  });




  it('describes AI pipelines as the AI Gateway desk, not a visual workflow builder', () => {
    const source = read('app/(vaulthost)/vaulthost/ai-pipelines/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/ai-gateway-starter/);
    expect(source).toMatch(/ai-gateway-pro/);
    expect(source).toMatch(/retainer-support-pro/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/probe/i);
    expect(source).toMatch(/playground/i);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/AI_PUBLIC_CHAT_PATH/);
    expect(source).not.toMatch(/Drag & Drop/i);
    expect(source).not.toMatch(/50\+/);
    expect(source).not.toMatch(/No Code Required/i);
    expect(source).not.toMatch(/₹1,999/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/Slack/i);
    expect(source).not.toMatch(/PagerDuty/i);
    expect(source).not.toMatch(/VaultVectorize/i);
    expect(source).not.toMatch(/Build your first pipeline/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no AI pipeline catalog SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/ai-pipelines has no AI pipeline catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No pipeline SKU; AI Gateway desk/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/open-ai-gateway-desk/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/ai-pipelines/);
  });

  it('describes monitoring as control-plane probes and honest telemetry, not an observability fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/monitoring/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/no monitoring/i);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/vaulthost\/status/);
    expect(source).toMatch(/\/api\/portal\/metrics/);
    expect(source).toMatch(/unpublished/i);
    expect(source).toMatch(/null/);
    expect(source).toMatch(/usage explorer/i);
    expect(source).toMatch(/customer attack traffic/i);
    expect(source).toMatch(/renderClaimValue\('uptime_sla'\)/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).not.toMatch(/Full-Stack Observability/i);
    expect(source).not.toMatch(/Grafana/i);
    expect(source).not.toMatch(/Prometheus/i);
    expect(source).not.toMatch(/Datadog/i);
    expect(source).not.toMatch(/PagerDuty/i);
    expect(source).not.toMatch(/OpenTelemetry/i);
    expect(source).not.toMatch(/Jaeger/i);
    expect(source).not.toMatch(/50\+/);
    expect(source).not.toMatch(/₹499/);
    expect(source).not.toMatch(/₹1,999/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/15s/);
    expect(source).not.toMatch(/PagerDuty \+ Slack/i);
    expect(source).not.toMatch(/threshold, anomaly, and composite/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/control-plane probes and honest telemetry/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/monitoring has no monitoring catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/Status probes and honest telemetry/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/read-control-plane-status-and-telemetry/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/monitoring/);
  });

  it('describes VaultAnalytics as first-party ingest and stored counts, not a RUM fleet', () => {
    const source = read('components/hosting/vault-analytics-landing.tsx');
    expect(read('app/(vaulthost)/vaulthost/vaultanalytics/page.tsx')).toMatch(/VaultAnalyticsLanding/);
    expect(read('app/(vaulthost)/vaulthost/analytics/page.tsx')).toMatch(/VaultAnalyticsLanding/);
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/analytics-starter/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/\/api\/v1\/analytics\/ingest/);
    expect(source).toMatch(/\/api\/v1\/analytics\/query/);
    expect(source).toMatch(/write key/i);
    expect(source).toMatch(/5,000/);
    expect(source).toMatch(/usage explorer/i);
    expect(source).toMatch(/billing meters/i);
    expect(source).toMatch(/LCP/);
    expect(source).toMatch(/unpublished/i);
    expect(source).toMatch(/renderClaimValue\('uptime_sla'\)/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).not.toMatch(/Google Analytics/i);
    expect(source).not.toMatch(/Plausible/i);
    expect(source).not.toMatch(/Metabase/i);
    expect(source).not.toMatch(/Mixpanel/i);
    expect(source).not.toMatch(/Cookieless/i);
    expect(source).not.toMatch(/GDPR Compliant/i);
    expect(source).not.toMatch(/Core Web Vitals/);
    expect(source).not.toMatch(/₹299/);
    expect(source).not.toMatch(/₹999/);
    expect(source).not.toMatch(/₹2,999/);
    expect(source).not.toMatch(/analytics-business/);
    expect(source).not.toMatch(/124,592/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/first-party event ingest and stored counts/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/vaultanalytics and \/vaulthost\/analytics describe VaultAnalytics/i);
    expect(read('lib/nav-config.ts')).toMatch(/First-party event ingest and stored counts/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/vaultanalytics-first-party/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/vaultanalytics/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/analytics/);
  });

  it('describes AI ops as Gateway keys, dual-control, and retainers, not a native ops fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/ai-ops/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/ai-gateway-starter/);
    expect(source).toMatch(/ai-gateway-pro/);
    expect(source).toMatch(/retainer-devops/);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_NOTE/);
    expect(source).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/GST is extra/i);
    expect(source).not.toMatch(/GST at checkout/i);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/probe/i);
    expect(source).toMatch(/dual-control/i);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/AI_PUBLIC_CHAT_PATH/);
    expect(source).not.toMatch(/AI-Operated/i);
    expect(source).not.toMatch(/15 Minutes Ahead/i);
    expect(source).not.toMatch(/Save 34%/i);
    expect(source).not.toMatch(/0ms of performance/i);
    expect(source).not.toMatch(/first cloud platform with native AI/i);
    expect(source).not.toMatch(/Enable AIOps/i);
    expect(source).not.toMatch(/D1 query/i);
    expect(source).not.toMatch(/R2 storage/i);
    expect(source).not.toMatch(/AWS/i);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no AI ops catalog SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/ai-ops has no AI ops catalog SKU/i);
    expect(read('lib/nav-config.ts')).toMatch(/No ops SKU; Gateway and dual-control/);
    expect(read('lib/content/kb-articles.ts')).toMatch(/ai-ops-is-gateway-and-dual-control/);
    expect(read('lib/seo/routes.ts')).toMatch(/\/vaulthost\/ai-ops/);
  });

  it('describes WordPress as a registry SKU with staff fulfillment, not a managed fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/wordpress/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/wordpress-managed/);
    expect(source).toMatch(/staff-managed/i);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/Portal → Deploy/);
    expect(source).not.toMatch(/99\.99%/);
    expect(source).not.toMatch(/Lightsail/i);
    expect(source).not.toMatch(/LiteSpeed/i);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/AWS/i);
    expect(source).not.toMatch(/10x Faster/i);
    expect(source).not.toMatch(/₹199/);
    expect(source).not.toMatch(/₹1,490/);
    expect(source).not.toMatch(/Launch in minutes/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Managed WordPress SKU wordpress-managed from the plan registry/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/wordpress sells wordpress-managed/i);
  });

  it('describes email as registry SKUs with mailboxes after credentials, not a live mail fleet', () => {
    const source = read('app/(vaulthost)/vaulthost/email/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/email-starter/);
    expect(source).toMatch(/email-business/);
    expect(source).toMatch(/staff-managed/i);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/create_email_account/);
    expect(source).toMatch(/stored panel username/);
    expect(source).not.toMatch(/99\.99%/);
    expect(source).not.toMatch(/mailboxes: 'Unlimited Mailboxes'/);
    expect(source).toMatch(/No unlimited mailboxes/);
    expect(source).not.toMatch(/\/mo per mailbox/i);
    expect(source).toMatch(/plan price/i);
    expect(source).not.toMatch(/₹49/);
    expect(source).not.toMatch(/₹99/);
    expect(source).not.toMatch(/₹149/);
    expect(source).not.toMatch(/₹399/);
    expect(source).not.toMatch(/Google Workspace/i);
    expect(source).not.toMatch(/Office 365/i);
    expect(source).not.toMatch(/Outlook/i);
    expect(source).not.toMatch(/Gmail/i);
    expect(source).not.toMatch(/AWS/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Email Starter and Email Business from the plan registry/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/email sells email-starter and email-business/i);
  });

  it('describes email routing as forwarding notes, not a routing SKU or live worker', () => {
    const source = read('app/(vaulthost)/vaulthost/email-routing/page.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/email-starter/);
    expect(source).toMatch(/email-business/);
    expect(source).toMatch(/no email-routing SKU|There is no email-routing SKU/i);
    expect(source).toMatch(/create_email_account/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/getActivePlans/);
    expect(source).toMatch(/no unlimited alias pack|No unlimited addresses/i);
    expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(source).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/₹149/);
    expect(source).not.toMatch(/₹0/);
    expect(source).not.toMatch(/Gmail/i);
    expect(source).not.toMatch(/Outlook/i);
    expect(source).not.toMatch(/Cloudflare/i);
    expect(source).not.toMatch(/Workers logic/i);
    expect(source).not.toMatch(/email-worker/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/no email-routing SKU/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/email-routing is notes for optional mailbox forwards/i);
  });

  it('keeps leftover email child URLs without third-party product names', () => {
    const titan = read('app/(vaulthost)/vaulthost/email/titan/page.tsx');
    const workspace = read('app/(vaulthost)/vaulthost/email/workspace/page.tsx');
    const leftover = read('lib/data/hosting-tiers-extended.ts');
    for (const source of [titan, workspace]) {
      expect(source).toMatch(/plan registry|email-starter|email-business/i);
      expect(source).toMatch(/CATALOG_TAX_CARD_NOTE/);
      expect(source).not.toMatch(/GST extra/i);
      expect(source).not.toMatch(/before GST/i);
      expect(source).toMatch(/CONTACT/);
      expect(source).toMatch(/create_email_account/);
      expect(source.replace(/\/vaulthost\/email\/titan\/?/g, '')).not.toMatch(/\bTitan\b/i);
      expect(source).not.toMatch(/Google Workspace/i);
      expect(source).not.toMatch(/Gmail/i);
      expect(source).not.toMatch(/Outlook/i);
      expect(source).not.toMatch(/₹49/);
      expect(source).toMatch(/No unlimited|not unlimited|not an unlimited|No\. Catalog mailbox/i);
    }
    expect(leftover).not.toMatch(/Titan Business Email/);
    expect(leftover).not.toMatch(/Google Workspace Reseller/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Custom-domain inbox access on VaultHost/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Team mailboxes on VaultHost/);
  });

  it('describes pricing as registry SKUs with INR+GST, not a competitor undercut table', () => {
    const source = read('app/(vaulthost)/vaulthost/pricing/page.tsx');
    const client = read('app/(vaulthost)/vaulthost/pricing/pricing-client.tsx');
    const layout = read('app/(vaulthost)/vaulthost/pricing/layout.tsx');
    const calculator = read('components/hosting/cloud-calculator.tsx');
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/INR plus GST|INR \+ GST/i);
    expect(source).toMatch(/data sovereignty/i);
    expect(source).toMatch(/local engineering support/i);
    expect(source).toMatch(/staff-managed/i);
    expect(source).toMatch(/listGaDeployRegions/);
    expect(source).toMatch(/getActivePlans/);
    expect(client).toMatch(/plan registry/i);
    expect(layout).toMatch(/plan registry/i);
    expect(calculator).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(calculator).not.toMatch(/GST extra/i);
    expect(source).not.toMatch(/AWS/i);
    expect(source).not.toMatch(/Azure/i);
    expect(client).not.toMatch(/AWS/i);
    expect(client).not.toMatch(/Azure/i);
    expect(source).not.toMatch(/save with VaultHost vs/i);
    expect(client).not.toMatch(/See exactly how much you save/i);
    expect(calculator).not.toMatch(/₹0 Egress/i);
    expect(calculator).not.toMatch(/AMD EPYC/i);
    expect(calculator).not.toMatch(/DDoS shield/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/No competitor price table/);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/pricing lists active paid plan-registry SKUs/i);
    expect(existsSync(path.join(ROOT, 'components/hosting/comparison-matrix.tsx'))).toBe(false);
  });

  it('describes the VaultHost home as registry SKUs, staff fulfillment, and inventory desks', () => {
    const page = read('app/(vaulthost)/vaulthost/page.tsx');
    const home = read('app/(vaulthost)/vaulthost/vaulthost-home-content.tsx');
    expect(page).toMatch(/INR plus GST/i);
    expect(page).not.toMatch(/38\+/);
    expect(page).not.toMatch(/4ms/);
    expect(page).not.toMatch(/cold start/i);
    expect(page).not.toMatch(/Deploy free/i);
    expect(home).toMatch(/plan registry/i);
    expect(home).toMatch(/INR plus GST/i);
    expect(home).toMatch(/data sovereignty/i);
    expect(home).toMatch(/local engineering support/i);
    expect(home).toMatch(/staff-managed/i);
    expect(home).toMatch(/listGaDeployRegions/);
    expect(home).toMatch(/getActivePlans/);
    expect(home).toMatch(/renderClaimValue\('uptime_sla'\)/);
    expect(home).toMatch(/renderClaimValue\('edge_locations'\)/);
    expect(home).toMatch(/Portal Support/);
    expect(home).not.toMatch(/typical edge vendor/i);
    expect(home).not.toMatch(/typical hyperscaler/i);
    expect(home).not.toMatch(/38\+/);
    expect(home).not.toMatch(/4ms/);
    expect(home).not.toMatch(/99\.99%/);
    expect(home).not.toMatch(/Deploy Free/i);
    expect(home).not.toMatch(/AWS/i);
    expect(home).not.toMatch(/Azure/i);
    expect(home).not.toMatch(/GCP/i);
    expect(home).not.toMatch(/Cloudflare/i);
    expect(home).not.toMatch(/Explore 32 Cloud Services/);
    expect(home).not.toMatch(/InfrastructureSliderV4/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/VaultHost home lists plan-registry SKUs/i);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost is the VaultHost public landing/i);
  });

  it('describes the cloud hub as shipped inventory desks, not a live global fleet', () => {
    const page = read('app/(vaulthost)/vaulthost/cloud/page.tsx');
    const hub = read('app/(vaulthost)/vaulthost/cloud/cloud-content.tsx');
    expect(page).toMatch(/cloud-content/);
    expect(hub).toMatch(/plan registry/i);
    expect(hub).toMatch(/INR plus GST/i);
    expect(hub).toMatch(/data sovereignty/i);
    expect(hub).toMatch(/local engineering support/i);
    expect(hub).toMatch(/getActivePlans/);
    expect(hub).toMatch(/renderClaimValue\('uptime_sla'\)/);
    expect(hub).toMatch(/renderClaimValue\('edge_locations'\)/);
    expect(hub).toMatch(/\/portal\/cloud\/storage\//);
    expect(hub).toMatch(/\/portal\/usage\//);
    expect(hub).toMatch(/inventory labels/i);
    expect(hub).toMatch(/CONTACT/);
    expect(hub).not.toMatch(/38\+/);
    expect(hub).not.toMatch(/99\.99%/);
    expect(hub).not.toMatch(/Auto-scaling/i);
    expect(hub).not.toMatch(/Managed Kubernetes/i);
    expect(hub).not.toMatch(/Microsecond/i);
    expect(hub).not.toMatch(/DDoS Mitigation/i);
    expect(hub).not.toMatch(/Interactive Map/i);
    expect(hub).not.toMatch(/AWS/i);
    expect(hub).not.toMatch(/Azure/i);
    expect(hub).not.toMatch(/Cloudflare/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/VaultHost cloud hub lists shipped inventory desks/i);
    expect(read('lib/nav-config.ts')).toMatch(/Signed-in inventory desks/);
    expect(read('public/llms.txt')).toMatch(/\/vaulthost\/cloud lists shipped signed-in inventory desks/i);
  });

  it('describes /docs/ai-agent as assistants, AI Gateway, and dual-control, not an autonomous fleet', () => {
    const source = read('app/(marketing)/docs/ai-agent/page.tsx');
    const visualizer = read('components/vaulthost/interactive/ActionGatewayVisualizer.tsx');
    const hub = read('app/(marketing)/docs/docs-client.tsx');
    expect(source).toMatch(/website assistant/i);
    expect(source).toMatch(/AI Gateway/);
    expect(source).toMatch(/ai-gateway-starter/);
    expect(source).toMatch(/ai-gateway-pro/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/getPlan/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/create_ticket/);
    expect(source).toMatch(/create_lead/);
    expect(source).toMatch(/create_record/);
    expect(source).toMatch(/dual-control/i);
    expect(source).toMatch(/AI_PUBLIC_CHAT_PATH/);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).not.toMatch(/autonomous agents/i);
    expect(source).not.toMatch(/Reasoning Plane Spec/i);
    expect(source).not.toMatch(/LiteLLM/i);
    expect(source).not.toMatch(/OpenAI/i);
    expect(source).not.toMatch(/Anthropic/i);
    expect(source).not.toMatch(/Claude/i);
    expect(visualizer).toMatch(/teaching walkthrough/i);
    expect(visualizer).not.toMatch(/Autonomous Operation/i);
    expect(visualizer).not.toMatch(/847291/);
    expect(visualizer).not.toMatch(/Action Executed/);
    expect(hub).not.toMatch(/autonomous reasoning engines/i);
    expect(hub).not.toMatch(/Autonomous agents can query/i);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/paid AI Gateway desk/i);
    expect(read('public/llms.txt')).toMatch(/\/docs\/ai-agent describes the website assistant/i);
  });

  it('describes /docs as a shipped documentation index, not a vendor integration spec', () => {
    const hub = read('app/(marketing)/docs/docs-client.tsx');
    const page = read('app/(marketing)/docs/page.tsx');
    expect(hub).toMatch(/Shipped docs, grouped/);
    expect(hub).toMatch(/\/docs\/customer\//);
    expect(hub).toMatch(/\/docs\/developer\//);
    expect(hub).toMatch(/\/docs\/api\//);
    expect(hub).toMatch(/\/docs\/partner\//);
    expect(hub).toMatch(/\/docs\/ai-agent\//);
    expect(hub).toMatch(/\/manuals\//);
    expect(hub).toMatch(/\/sops\//);
    expect(hub).toMatch(/hashed/i);
    expect(hub).toMatch(/Idempotency-Key/);
    expect(hub).toMatch(/staff authorize/i);
    expect(hub).toMatch(/list.price|list prices/i);
    expect(hub).toMatch(/GET \/api\/openapi/);
    expect(hub).toMatch(/not a live playground/i);
    expect(hub).toMatch(/CONTACT/);
    expect(hub).toMatch(/ISO 27001-aligned/);
    expect(hub).toMatch(/PCI-DSS compliant payment processing via Razorpay/);
    expect(hub).toMatch(/staff-managed/i);
    expect(hub).not.toMatch(/Zero-Scrape/);
    expect(hub).not.toMatch(/zero-scrap/i);
    expect(hub).not.toMatch(/OAuth/);
    expect(hub).not.toMatch(/Model Context Protocol/);
    expect(hub).not.toMatch(/\bMCP\b/);
    expect(hub).not.toMatch(/Interactive Spec/);
    expect(hub).not.toMatch(/github.com\/elsxglobal\/vaulthost/);
    expect(hub).not.toMatch(/Node Attestation/);
    expect(hub).not.toMatch(/Peering & Interconnect/);
    expect(hub).not.toMatch(/ISO 27001 Certified/);
    expect(hub).not.toMatch(/\bAWS\b/);
    expect(hub).not.toMatch(/GoTrue/);
    expect(hub).not.toMatch(/PostgREST/);
    expect(page).toMatch(/metadataForServicePath\('\/docs'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Documentation hub — shipped manuals, partner HTTP notes, and procedures/);
    expect(read('public/llms.txt')).toMatch(/Docs hub: \/docs indexes shipped customer notes/i);
  });

  it('describes /docs/partner as the shipped reseller HTTP API, not an MCP vendor spec', () => {
    const source = read('app/(marketing)/docs/partner/page.tsx');
    expect(source).toMatch(/\/api\/v1\/reseller/);
    expect(source).toMatch(/Idempotency-Key/);
    expect(source).toMatch(/spend cap/i);
    expect(source).toMatch(/staff authorize/i);
    expect(source).toMatch(/list.price|list prices/i);
    expect(source).toMatch(/plan registry/i);
    expect(source).toMatch(/reseller-hosting-starter/);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/getPlan/);
    expect(source).toMatch(/paiseToRupees/);
    expect(source).toMatch(/\/partners/);
    expect(source).toMatch(/\/vaulthost\/reseller/);
    expect(source).toMatch(/\/vaulthost\/partner-api/);
    expect(source).toMatch(/link_customer/);
    expect(source).toMatch(/order_create/);
    expect(source).toMatch(/hashed/i);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).toMatch(/PCI-DSS compliant payment processing via Razorpay/);
    expect(source).not.toMatch(/zero-scraping/i);
    expect(source).not.toMatch(/Zero-Scraping/);
    expect(source).not.toMatch(/Delegated OAuth/);
    expect(source).not.toMatch(/cryptographic audit ledger/);
    expect(source).not.toMatch(/Model Context Protocol/);
    expect(source).not.toMatch(/MCP client/);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(read('app/(marketing)/docs/partner/layout.tsx')).toMatch(/metadataForServicePath\('\/docs\/partner'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Partner Manual — reseller HTTP API after staff authorize/);
    expect(read('public/llms.txt')).toMatch(/\/docs\/partner describes the shipped reseller HTTP API/i);
    expect(read('lib/content/kb-steps.ts')).toMatch(/\/docs\/partner/);
  });

  it('describes /docs/developer as the TypeScript client and shipped HTTP notes', () => {
    const source = read('app/(marketing)/docs/developer/page.tsx');
    expect(source).toMatch(/TypeScript client and HTTP notes/);
    expect(source).toMatch(/\/api\/downloads\/sdk-typescript/);
    expect(source).toMatch(/GET \/api\/openapi/);
    expect(source).toMatch(/\/api\/v1\/ai\/chat\/completions/);
    expect(source).toMatch(/\/api\/v1\/analytics\/ingest/);
    expect(source).toMatch(/\/api\/v1\/reseller/);
    expect(source).toMatch(/staff authorize/i);
    expect(source).toMatch(/live probe|gateway probe/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/getUser\(\)/);
    expect(source).toMatch(/app_metadata/);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).toMatch(/PCI-DSS compliant payment processing via Razorpay/);
    expect(source).toMatch(/workers-starter/);
    expect(source).not.toMatch(/Zero-Scrape/);
    expect(source).not.toMatch(/zero-scrap/i);
    expect(source).not.toMatch(/OAuth/);
    expect(source).not.toMatch(/Model Context Protocol/);
    expect(source).not.toMatch(/\bMCP\b/);
    expect(source).not.toMatch(/npm i @vaulthost\/sdk/);
    expect(source).not.toMatch(/deployWorker/);
    expect(source).not.toMatch(/ML-KEM/);
    expect(source).not.toMatch(/FedRAMP/);
    expect(source).not.toMatch(/GitHub/);
    expect(source).not.toMatch(/Datadog/);
    expect(source).not.toMatch(/Slack/);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(source).not.toMatch(/ISO 27001 Certified/);
    expect(read('app/(marketing)/docs/developer/layout.tsx')).toMatch(/metadataForServicePath\('\/docs\/developer'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/Developer Manual — TypeScript client and HTTP notes/);
    expect(read('public/llms.txt')).toMatch(/\/docs\/developer describes the downloadable TypeScript pack/i);
    expect(read('lib/content/kb-steps.ts')).toMatch(/\/docs\/developer/);
    expect(read('app/(marketing)/docs/docs-client.tsx')).toMatch(/Downloadable TypeScript client/);
  });

  it('describes /docs/api as public HTTP notes with shipped limits, not a playground', () => {
    const source = read('app/(marketing)/docs/api/page.tsx');
    expect(source).toMatch(/Public HTTP notes/);
    expect(source).toMatch(/GET \/api\/health/);
    expect(source).toMatch(/GET \/api\/status/);
    expect(source).toMatch(/GET \/api\/openapi/);
    expect(source).toMatch(/\/api\/v1\/ai\/chat\/completions/);
    expect(source).toMatch(/\/api\/v1\/analytics\/ingest/);
    expect(source).toMatch(/\/api\/v1\/reseller/);
    expect(source).toMatch(/staff authorize/i);
    expect(source).toMatch(/live probe|gateway probe/i);
    expect(source).toMatch(/CONTACT/);
    expect(source).toMatch(/getUser\(\)/);
    expect(source).toMatch(/app_metadata/);
    expect(source).toMatch(/ISO 27001-aligned/);
    expect(source).toMatch(/PCI-DSS compliant payment processing via Razorpay/);
    expect(source).toMatch(/<ai_gateway_key>/);
    expect(source).toMatch(/<site_write_key>/);
    expect(source).toMatch(/<reseller_api_key>/);
    expect(source).not.toMatch(/vh_live_/);
    expect(source).not.toMatch(/Execute Request/);
    expect(source).not.toMatch(/sandbox credentials/);
    expect(source).not.toMatch(/npm install @vaulthost\/sdk/);
    expect(source).not.toMatch(/api\.elsxglobal\.com/);
    expect(source).not.toMatch(/Model Context Protocol/);
    expect(source).not.toMatch(/MCP JSON-RPC/);
    expect(source).not.toMatch(/\bMCP\b/);
    expect(source).not.toMatch(/\bClaude\b/);
    expect(source).not.toMatch(/\bGemini\b/);
    expect(source).not.toMatch(/\bOpenAI\b/);
    expect(source).not.toMatch(/python/i);
    expect(source).not.toMatch(/\bGo SDK\b/);
    expect(source).not.toMatch(/ISO 27001 Certified/);
    expect(source).not.toMatch(/\bAWS\b/);
    expect(read('app/(marketing)/docs/api/layout.tsx')).toMatch(/metadataForServicePath\('\/docs\/api'\)/);
    expect(read('lib/seo/service-catalog.ts')).toMatch(/API Manual — public HTTP notes with shipped limits/);
    expect(read('public/llms.txt')).toMatch(/\/docs\/api — public HTTP notes/);
    expect(read('lib/content/kb-steps.ts')).toMatch(/\/docs\/api\//);
    expect(read('app/(marketing)/docs/docs-client.tsx')).toMatch(/health, GET \/api\/openapi/);
  });

  it('keeps nav, home tiles, and footer chrome aligned with shipped desks', () => {
    const nav = read('lib/nav-config.ts');
    const home = read('app/(marketing)/home-client.tsx');
    const footer = read('components/navigation/enterprise-footer-v4.tsx');
    const seo = read('lib/seo/service-catalog.ts');
    expect(nav).toMatch(/Namespace inventory; no live cluster/);
    expect(nav).toMatch(/Project inventory; queued deploy/);
    expect(nav).toMatch(/Account file store on this deployment/);
    expect(nav).toMatch(/Origin, domain, and cache TTL/);
    expect(nav).toMatch(/Detect or block policy inventory/);
    expect(nav).toMatch(/Account key-value; not edge KV/);
    expect(nav).toMatch(/Queue inventory; broker on the desk/);
    expect(nav).toMatch(/Hashed token once; connector required/);
    expect(nav).not.toMatch(/Managed Kubernetes/i);
    expect(nav).not.toMatch(/Git-deploy in seconds/i);
    expect(nav).not.toMatch(/S3-compatible namespaces/i);
    expect(nav).not.toMatch(/Application firewall/i);
    expect(nav).not.toMatch(/Cache and edge delivery/i);
    expect(nav).not.toMatch(/Containers \(K8s\)/);
    expect(nav).not.toMatch(/Workers \(Edge\)/);
    expect(home).toMatch(/Session, MFA, and org IAM/);
    expect(home).not.toMatch(/Identity-aware access/i);
    expect(home).not.toMatch(/replace VPN/i);
    expect(footer).toMatch(/Zero Trust/);
    expect(footer).toMatch(/VaultWorkers/);
    expect(footer).not.toMatch(/Zero Trust & WAF/);
    expect(footer).not.toMatch(/Edge Workers/);
    expect(seo).toMatch(/Object Storage — account file store on this deployment/);
    expect(seo).not.toMatch(/S3-compatible namespaces/i);
    expect(seo).not.toMatch(/S3 compatible storage India/i);
  });

  it('keeps marketing home, about, pricing, contact, and division chrome on claims and the plan registry', () => {
    const home = read('app/(marketing)/home-client.tsx');
    const hero = read('components/home/ElsxHero.tsx');
    const about = read('app/(marketing)/about/page.tsx');
    const pricing = read('app/(marketing)/pricing/page.tsx');
    const pricingLayout = read('app/(marketing)/pricing/layout.tsx');
    const contact = read('app/(marketing)/contact/page.tsx');
    const footer = read('components/navigation/enterprise-footer-v4.tsx');
    const compliance = read('components/ui/compliance-section.tsx');
    const seo = read('lib/seo.ts');
    const middleware = read('middleware.ts');
    const status = read('app/(vaulthost)/vaulthost/status/page.tsx');
    expect(hero).toMatch(/ISO 27001-aligned/);
    expect(hero).not.toMatch(/SOC 2 Type II/);
    expect(hero).not.toMatch(/Post-Quantum TLS/);
    expect(home).toMatch(/Active clients/);
    expect(home).not.toMatch(/Fortune 500/);
    expect(home).not.toMatch(/4ms latency/);
    expect(home).not.toMatch(/\$4\.2B|4\.2B/);
    expect(about).toMatch(/getClaim\('clients'\)/);
    expect(about).toMatch(/listOffices/);
    expect(about).not.toMatch(/over 200/);
    expect(about).not.toMatch(/Industry Awards/);
    expect(pricing).toMatch(/getActivePlans\('vps'\)/);
    expect(pricing).toMatch(/paiseToRupees/);
    expect(pricing).not.toMatch(/monthly: 0/);
    expect(pricing).not.toMatch(/3999/);
    expect(pricingLayout).not.toMatch(/Starter Rs 0/);
    expect(contact).toMatch(/listOffices/);
    expect(contact).not.toMatch(/Eindhoven/);
    expect(contact).not.toMatch(/4 business hours/);
    expect(footer).toMatch(/listOffices/);
    expect(footer).not.toMatch(/ELSxSoftwareoverload/);
    expect(compliance).toMatch(/ISO 27001-aligned/);
    expect(seo).not.toMatch(/ELSxSoftwareoverload/);
    expect(seo).not.toMatch(/201-500/);
    expect(middleware).toMatch(/status: 410/);
    expect(middleware).not.toMatch(/proto === 'http'/);
    expect(middleware).not.toMatch(/url\.hostname = 'www\.elsxglobal\.com'/);
    expect(read('next.config.js')).not.toMatch(/has: \[\{ type: 'host', value: 'elsxglobal.com' \}\]/);
    expect(status).toMatch(/collectPublicStatus/);
  });

  it('keeps leftover catalogs from inventing runtime, clocks, tax language, and rupee bands', () => {
    const leftoverTiers = read('lib/data/hosting-tiers-extended.ts');
    const leftoverKb = read('lib/data/kb-content.ts');
    const leftoverDeep = read('lib/data/service-deep.ts');
    const leftoverVerticals = read('lib/data/verticals-extended.ts');
    const leftoverPricing = read('lib/data/pricing.ts');
    const leftoverTypes = read('lib/hosting-types.ts');
    expect(leftoverTiers).not.toMatch(/Unmetered/);
    expect(leftoverTiers).not.toMatch(/Instant Provisioning/);
    expect(leftoverTiers).not.toMatch(/Rs 199/);
    expect(leftoverTiers).not.toMatch(/Rs 49/);
    expect(leftoverTiers).not.toMatch(/6 global/);
    expect(leftoverTiers).not.toMatch(/Automatically provision additional containers/);
    expect(leftoverKb).not.toMatch(/30 Minutes/);
    expect(leftoverKb).not.toMatch(/:2083/);
    expect(leftoverKb).not.toMatch(/:2096/);
    expect(leftoverKb).not.toMatch(/Multi-region/);
    expect(leftoverKb).not.toMatch(/Rs 250/);
    expect(leftoverKb).not.toMatch(/2-4 hours/);
    expect(leftoverKb).not.toMatch(/5-15 minutes/);
    expect(leftoverKb).not.toMatch(/2-5 minutes/);
    expect(leftoverKb).not.toMatch(/30 seconds/);
    expect(leftoverKb).not.toMatch(/Restore Backup/);
    expect(leftoverKb).not.toMatch(/All VaultHost plans include free SSL/);
    expect(leftoverKb).not.toMatch(/saved payment method/);
    expect(leftoverKb).not.toMatch(/Instant after payment/);
    expect(leftoverDeep).not.toMatch(/from Rs 2L/);
    expect(leftoverDeep).not.toMatch(/Rs 2-5 lakhs/);
    expect(leftoverDeep).not.toMatch(/60 days before they leave/);
    expect(leftoverDeep).not.toMatch(/99%\+ accuracy/);
    expect(leftoverVerticals).not.toMatch(/21 CFR Part 11 compliant/);
    expect(leftoverVerticals).not.toMatch(/PCI-DSS compliant banking/);
    expect(leftoverPricing).not.toMatch(/Auto-scaling infrastructure/);
    expect(leftoverTypes).not.toMatch(/Affordable/);
    expect(leftoverTypes).not.toMatch(/Auto-scaling cloud/);
    expect(read('app/(vaulthost)/vaulthost/pricing/pricing-client.tsx')).not.toMatch(/GST is added/);
    expect(read('app/(vaulthost)/vaulthost/wordpress/page.tsx')).not.toMatch(/GST is added/);
    expect(read('app/(vaulthost)/vaulthost/vps/page.tsx')).not.toMatch(/GST is added/);
    expect(read('app/(vaulthost)/vaulthost/shared/page.tsx')).not.toMatch(/GST is added/);
    expect(read('app/(vaulthost)/vaulthost/dedicated/page.tsx')).not.toMatch(/GST is added/);
    expect(read('app/(vaulthost)/vaulthost/dedicated/page.tsx')).not.toMatch(/10Gbps/);
    expect(read('lib/platform/plan-registry.ts')).not.toMatch(/10Gbps/);
    expect(read('public/llms.txt')).not.toMatch(/GST is added/);
    expect(read('app/(vaulthost)/vaulthost/checkout/checkout-client.tsx')).not.toMatch(/2-4 hours/);
    expect(read('components/portal/ActionConfirmationModal.tsx')).not.toMatch(/within 15 minutes/);
    expect(read('supabase/functions/send-email/index.ts')).not.toMatch(/2-4 hours/);
    expect(read('supabase/functions/send-email/index.ts')).not.toMatch(/4 business hours/);
    expect(read('supabase/functions/send-email/index.ts')).not.toMatch(/elsxglobal\.cloud\/portal/);
  });
});
