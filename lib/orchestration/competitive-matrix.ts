/**
 * Competitive product-family matrix — VaultHost vs major vendors.
 *
 * Status legend:
 *   have      — purchasable / operable today (plan-registry + portal path)
 *   building  — schema/API partial; not hyperscaler-complete
 *   planned   — roadmap, no fake "live" marketing
 *   later     — out of scope near-term (honesty)
 *   n/a       — not applicable for this product family at VaultHost
 *
 * Do NOT claim AWS/GCP parity. Founder positioning: data sovereignty, INR+GST, local eng support.
 */

export type MatrixStatus = 'have' | 'building' | 'planned' | 'later' | 'n/a';

export interface CompetitiveFamilyRow {
  family: string;
  aws: string;
  gcp: string;
  cloudflare: string;
  alibaba: string;
  hostinger: string;
  godaddy: string;
  vaulthost: MatrixStatus;
  evidence: string;
  notes: string;
}

export const COMPETITIVE_SERVICE_MATRIX: readonly CompetitiveFamilyRow[] = [
  {
    family: 'Compute (VPS / VM)',
    aws: 'EC2',
    gcp: 'Compute Engine',
    cloudflare: '—',
    alibaba: 'ECS',
    hostinger: 'VPS',
    godaddy: 'VPS',
    vaulthost: 'have',
    evidence: 'plan-registry vps-* + hosting_orders/services',
    notes: 'Manual fulfillment default; Proxmox adapter when nodes active',
  },
  {
    family: 'Shared / web hosting',
    aws: 'Lightsail',
    gcp: '—',
    cloudflare: '—',
    alibaba: 'Shared Web Hosting',
    hostinger: 'Shared / WP',
    godaddy: 'Web hosting',
    vaulthost: 'have',
    evidence: 'plan-registry shared_hosting',
    notes: 'Hestia/CyberPanel adapters for auto path',
  },
  {
    family: 'Domains / DNS',
    aws: 'Route 53',
    gcp: 'Cloud DNS',
    cloudflare: 'DNS',
    alibaba: 'DNS / Domains',
    hostinger: 'Domains + DNS',
    godaddy: 'Domains + DNS',
    vaulthost: 'building',
    evidence: '/api/cloud/dns + portal DNS console',
    notes: 'DNS ops exist; registrar/domain commerce not full GoDaddy parity',
  },
  {
    family: 'CDN / Edge',
    aws: 'CloudFront',
    gcp: 'Cloud CDN',
    cloudflare: 'CDN',
    alibaba: 'CDN',
    hostinger: 'CDN add-on',
    godaddy: 'CDN add-on',
    vaulthost: 'building',
    evidence: 'cdn-starter/pro + edge_cdn_policies + /api/cloud/cdn; adapter status=later',
    notes: 'Control plane beta — not a global Anycast CDN fleet',
  },
  {
    family: 'WAF / DDoS',
    aws: 'WAF / Shield',
    gcp: 'Cloud Armor',
    cloudflare: 'WAF / Spectrum',
    alibaba: 'WAF / Anti-DDoS',
    hostinger: 'Basic WAF',
    godaddy: 'Basic firewall',
    vaulthost: 'building',
    evidence: 'waf-starter + edge_waf_policies + /api/cloud/waf; adapter status=later',
    notes: 'Policy plane beta — nginx rate limit ≠ scrubbing network',
  },
  {
    family: 'Object storage',
    aws: 'S3',
    gcp: 'GCS',
    cloudflare: 'R2',
    alibaba: 'OSS',
    hostinger: '—',
    godaddy: '—',
    vaulthost: 'have',
    evidence: 'object_storage plans + /api/cloud/storage',
    notes: 'Paid starters; no free forever SKU',
  },
  {
    family: 'Block storage',
    aws: 'EBS',
    gcp: 'Persistent Disk',
    cloudflare: '—',
    alibaba: 'Disk',
    hostinger: 'VPS disk',
    godaddy: 'VPS disk',
    vaulthost: 'building',
    evidence: 'Tied to VPS SKUs, not standalone volume product',
    notes: 'Standalone volume marketplace later',
  },
  {
    family: 'Managed DB',
    aws: 'RDS / Aurora',
    gcp: 'Cloud SQL',
    cloudflare: 'D1 / Hyperdrive',
    alibaba: 'RDS',
    hostinger: 'Managed MySQL',
    godaddy: 'Managed DB add-on',
    vaulthost: 'have',
    evidence: 'managed_db plans + /api/cloud/managed-db',
    notes: 'Control-plane + manual/auto provision path; not Aurora-class HA',
  },
  {
    family: 'Containers / K8s-lite',
    aws: 'ECS / EKS',
    gcp: 'GKE / Cloud Run',
    cloudflare: 'Containers',
    alibaba: 'ACK / SAE',
    hostinger: '—',
    godaddy: '—',
    vaulthost: 'building',
    evidence: 'containers plans + /api/cloud/containers',
    notes: 'Namespace console; not managed Kubernetes',
  },
  {
    family: 'Serverless / Workers',
    aws: 'Lambda',
    gcp: 'Cloud Functions',
    cloudflare: 'Workers',
    alibaba: 'Function Compute',
    hostinger: '—',
    godaddy: '—',
    vaulthost: 'have',
    evidence: 'edge_compute plans + /api/cloud/workers + usageMeter',
    notes: 'Metering writers shipped; scale ≠ CF Workers network',
  },
  {
    family: 'Tunnels / private access',
    aws: 'PrivateLink / SSM',
    gcp: 'IAP / PSC',
    cloudflare: 'Tunnel',
    alibaba: 'PrivateLink',
    hostinger: '—',
    godaddy: '—',
    vaulthost: 'have',
    evidence: 'tunnels plans + /api/cloud/tunnel',
    notes: 'Paid starters only',
  },
  {
    family: 'Email hosting',
    aws: 'WorkMail / SES',
    gcp: '—',
    cloudflare: 'Email Routing',
    alibaba: 'DirectMail',
    hostinger: 'Email',
    godaddy: 'Email / Microsoft 365',
    vaulthost: 'planned',
    evidence: 'lib/provisioning/mail.ts adapter stub',
    notes: 'Transactional via integrations; mailbox product later',
  },
  {
    family: 'SSL certificates',
    aws: 'ACM',
    gcp: 'Certificate Manager',
    cloudflare: 'Universal SSL',
    alibaba: 'SSL Certificates',
    hostinger: 'Free SSL',
    godaddy: 'SSL SKUs',
    vaulthost: 'building',
    evidence: 'Coolify/proxy TLS; no ACM-class API product',
    notes: 'Included with hosting; not a sold cert SKU',
  },
  {
    family: 'Backups',
    aws: 'Backup / snapshots',
    gcp: 'Backup',
    cloudflare: '—',
    alibaba: 'Backup',
    hostinger: 'Backups',
    godaddy: 'Backups',
    vaulthost: 'building',
    evidence: 'elsxglobal-backup nightly pg_dump',
    notes: 'Platform backup ≠ customer self-serve backup product',
  },
  {
    family: 'Monitoring / observability',
    aws: 'CloudWatch',
    gcp: 'Cloud Monitoring',
    cloudflare: 'Analytics',
    alibaba: 'CloudMonitor',
    hostinger: 'Basic uptime',
    godaddy: 'Basic',
    vaulthost: 'building',
    evidence: '/api/status live probes',
    notes: 'No metrics/logs/traces product yet',
  },
  {
    family: 'IAM / RBAC',
    aws: 'IAM',
    gcp: 'IAM',
    cloudflare: 'Account roles',
    alibaba: 'RAM',
    hostinger: 'Team roles',
    godaddy: 'Account users',
    vaulthost: 'building',
    evidence: 'adminPrivilege multi-role (A-01) + Action Gateway',
    notes: 'Staff RBAC shipped; org/tenant IAM hierarchy still P1',
  },
  {
    family: 'Marketplace',
    aws: 'Marketplace',
    gcp: 'Marketplace',
    cloudflare: 'Apps',
    alibaba: 'Marketplace',
    hostinger: '—',
    godaddy: 'Apps',
    vaulthost: 'building',
    evidence: 'lib/marketplace + /portal/marketplace + private offers + publisher SKU',
    notes: 'First-party App Store + quote-backed private offers; ISV payouts still staff',
  },
  {
    family: 'Support tiers / retainers',
    aws: 'Support plans',
    gcp: 'Support',
    cloudflare: 'Preferred Partner',
    alibaba: 'Enterprise support',
    hostinger: 'Priority support',
    godaddy: 'Pro support',
    vaulthost: 'have',
    evidence: 'retainer-* plans in plan-registry',
    notes: 'INR retainers; hour tracking table still open',
  },
  {
    family: 'AI inference gateway',
    aws: 'Bedrock / SageMaker',
    gcp: 'Vertex AI',
    cloudflare: 'Workers AI',
    alibaba: 'Bailian / PAI',
    hostinger: '—',
    godaddy: '—',
    vaulthost: 'building',
    evidence: 'LiteLLM proxy + paid entitlement + fallback chain in lib/ai/router.ts',
    notes: 'Routes to configured models only. No synthetic completion. Not a Bedrock or Vertex fleet.',
  },
];

export function summarizeMatrix(rows: readonly CompetitiveFamilyRow[] = COMPETITIVE_SERVICE_MATRIX) {
  const counts: Record<MatrixStatus, number> = {
    have: 0,
    building: 0,
    planned: 0,
    later: 0,
    'n/a': 0,
  };
  for (const row of rows) counts[row.vaulthost] += 1;
  return counts;
}
