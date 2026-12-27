/**
 * Centralized Pricing Data
 *
 * Source of truth for hosting tier metadata used by the dynamic route
 * /vaulthost/hosting/[tier]. Prices are loaded from Supabase hosting_plans
 * at runtime; this file provides the tier-level metadata (hero, features,
 * comparison data) that does not change per-plan.
 */

export interface HostingTier {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  heroImage: string;
  highlights: string[];
  features: { label: string; description: string }[];
  faqs: { question: string; answer: string }[];
  seoMeta: {
    title: string;
    description: string;
    keywords: string[];
    canonical: string;
  };
}

export const hostingTiers: HostingTier[] = [
  {
    slug: 'shared',
    name: 'Shared Hosting',
    tagline: 'Perfect for personal sites and small businesses',
    description: 'Shared hosting SKUs from the plan registry. Panel access, if included, is recorded at fulfillment.',
    icon: 'Globe',
    heroImage: '',
    highlights: [
      'SSL after the hostname is assigned',
      'Staff-delivered credentials after payment',
      'Domain is a separate SKU',
      'Published SLA target from the claims registry',
      'Backup policy confirmed on the purchased plan',
      'Support through portal tickets',
    ],
    features: [
      { label: 'NVMe SSD Storage', description: 'All shared plans use NVMe SSD storage for 10x faster I/O than traditional SSDs.' },
      { label: 'CDN', description: 'A counted global CDN fleet is not published.' },
      { label: 'Bandwidth', description: 'Bandwidth follows the purchased plan. Unlimited is not claimed here.' },
      { label: 'App installs', description: 'Application installs are confirmed after credentials are delivered.' },
    ],
    faqs: [
      { question: 'Can I host multiple websites on shared hosting?', answer: 'Site counts follow the purchased shared SKU on the plan registry.' },
      { question: 'Do you offer a money-back guarantee?', answer: 'No. All VaultHost orders are non-refundable once placed. Contact sales before purchase if you need help choosing a plan.' },
      { question: 'Is SSH access available?', answer: 'Yes, SSH access is included on all shared hosting plans for secure file management.' },
    ],
    seoMeta: {
      title: 'Shared Hosting India — Fast, Reliable, Enterprise | VaultHost',
      description: 'Shared hosting catalog SKUs from the plan registry. Plans from ₹99/mo. All sales final.',
      keywords: ['shared hosting India', 'managed shared hosting', 'VaultHost shared hosting'],
      canonical: 'https://elsxglobal.com/vaulthost/shared',
    },
  },
  {
    slug: 'wordpress',
    name: 'WordPress Hosting',
    tagline: 'Optimized for speed, built for scale',
    description: 'WordPress hosting SKUs from the plan registry. Updates, backups, and staging are confirmed on the purchased plan.',
    icon: 'FileText',
    heroImage: '',
    highlights: [
      'WordPress SKU from the plan registry',
      'Staging only if the plan records it',
      'Backup retention confirmed on the plan',
      'SSH or panel after credentials',
      'SSL after hostname assignment',
      'Cache plugin is a customer install unless the plan lists it',
    ],
    features: [
      { label: 'Caching', description: 'A published page-load multiplier is not claimed.' },
      { label: 'Staging Sites', description: 'Create a staging copy of your site to test changes before going live.' },
      { label: 'Automatic Updates', description: 'WordPress core, themes, and plugins update automatically with rollback support.' },
      { label: 'WP-CLI', description: 'Manage WordPress from the command line with pre-installed WP-CLI.' },
    ],
    faqs: [
      { question: 'Can I migrate my existing WordPress site for free?', answer: 'No migration SKU is in the plan registry. Staff hours can be scoped after the destination host is purchased.' },
      { question: 'Do you support storefront plugins?', answer: 'WordPress plans can host a catalog and checkout plugin you install. A published visitor cap is not claimed.' },
      { question: 'How many WordPress sites can I install?', answer: 'Site counts follow the purchased WordPress SKU on the plan registry.' },
    ],
    seoMeta: {
      title: 'Managed WordPress Hosting India — Fast & Secure | VaultHost',
      description: 'Managed WordPress hosting from the plan registry. Plans from ₹2,490/mo.',
      keywords: ['wordpress hosting India', 'managed wordpress', 'wordpress hosting mumbai', 'best wordpress hosting'],
      canonical: 'https://elsxglobal.com/vaulthost/wordpress',
    },
  },
  {
    slug: 'vps',
    name: 'VPS Hosting',
    tagline: 'Catalog SKUs, INR checkout, staff fulfillment',
    description: 'VPS sizes from the plan registry. Checkout is INR plus GST. Staff deliver credentials until a node adapter is assigned. The portal desk shows what was recorded.',
    icon: 'Server',
    heroImage: '',
    highlights: [
      'Registry VPS SKUs and INR prices',
      'India GA checkout ids',
      'OS label stored at checkout',
      'Staff fulfillment until an adapter is assigned',
      'Portal service desk after credentials',
      'Local engineering support',
    ],
    features: [
      { label: 'Catalog sizes', description: 'vCPU, RAM, NVMe storage, and bandwidth labels come from the plan registry.' },
      { label: 'Checkout labels', description: 'OS, hostname, panel, SSH key, and India GA city are stored on the order. Fulfillment applies them.' },
      { label: 'No DDoS SKU', description: 'These plans do not sell a scrubbing network. Incidents go to Portal Support with the service id.' },
      { label: 'Service desk', description: 'Login, console URL, and IP appear after staff or an adapter record them.' },
    ],
    faqs: [
      { question: 'When do I get access?', answer: 'After payment and claim, a hosting service is created. Default fulfillment is staff-managed until a node adapter is assigned. Credentials appear on the portal service desk after they are recorded.' },
      { question: 'Does checkout boot an OS live?', answer: 'No. Checkout stores an OS label. Staff or an adapter apply it when the host is saved. This catalog does not offer a custom ISO upload from the VPS landing.' },
      { question: 'Is DDoS protection included?', answer: 'There is no catalog DDoS SKU on these plans. Open Portal Support with the service id if the server is under attack.' },
    ],
    seoMeta: {
      title: 'VPS catalog — INR+GST checkout, staff fulfillment | VaultHost',
      description: 'VaultHost VPS SKUs from the plan registry. INR plus GST checkout, India GA ids, and portal credentials after fulfillment.',
      keywords: ['vps hosting India', 'VaultHost VPS', 'INR VPS checkout', 'VPS portal credentials'],
      canonical: 'https://www.elsxglobal.com/vaulthost/vps',
    },
  },
  {
    slug: 'cloud',
    name: 'Cloud Hosting',
    tagline: 'Auto-scaling infrastructure for modern apps',
    description: 'Cloud hosting notes. Live SKUs and the published SLA target come from the plan registry and claims.',
    icon: 'Cloud',
    heroImage: '',
    highlights: [
      'Scaling confirmed at fulfillment',
      'Region confirmed at fulfillment',
      'Published SLA target from the claims registry',
      'WAF inventory is staff-managed',
      'Load balancer only if the plan records it',
      'Portal desks after credentials',
    ],
    features: [
      { label: 'Auto-Scaling', description: 'Automatic scale events are not claimed until fulfillment records them.' },
      { label: 'Multi-Region', description: 'India GA checkout ids are pune, mumbai, and delhi. Automatic failover is not claimed.' },
      { label: 'Load Balancer', description: 'A load balancer is included only when the purchased plan lists it.' },
      { label: 'WAF', description: 'WAF inventory is staff-managed. A live third-party WAF fleet is not claimed.' },
    ],
    faqs: [
      { question: 'How does auto-scaling work?', answer: 'Scale events are confirmed at fulfillment. This leftover note does not claim automatic CPU or RAM changes.' },
      { question: 'Can I deploy in multiple regions?', answer: 'Region is stored at checkout. Automatic DNS failover is not claimed.' },
      { question: 'Is there a long-term contract?', answer: 'Billing cycle follows the purchased plan. Cancellation follows the terms of service.' },
    ],
    seoMeta: {
      title: 'Cloud Hosting India — Auto-Scaling, Multi-Region | VaultHost',
      description: 'Cloud hosting notes. Live INR prices come from the plan registry.',
      keywords: ['cloud hosting India', 'auto scaling hosting', 'multi region cloud', 'enterprise cloud hosting'],
      canonical: 'https://elsxglobal.com/vaulthost/cloud',
    },
  },
  {
    slug: 'dedicated',
    name: 'Dedicated Metal',
    tagline: 'Catalog SKU with INR+GST checkout and staff fulfillment',
    description: 'Dedicated Metal from the plan registry. Custom RAM and disk are scoped with sales. Credentials arrive after staff or adapter fulfillment.',
    icon: 'HardDrive',
    heroImage: '',
    highlights: [
      'Dedicated physical host from the plan registry',
      'IPMI or KVM console after fulfillment binds access',
      'Custom RAM and disk by quote',
      'India GA checkout ids',
      'INR plus GST billing',
      'Local engineering support',
    ],
    features: [
      { label: 'Catalog SKU', description: 'Plan id dedicated-metal. Price and features come from the plan registry.' },
      { label: 'Staff fulfillment', description: 'Default fulfillment is staff-managed until a node adapter is assigned.' },
      { label: 'Portal delivery', description: 'Console, credentials, and IP fields appear after they are recorded on the service.' },
      { label: 'Custom Config', description: 'Custom RAM, storage, and GPU configurations are quotes. They are not self-serve chassis SKUs.' },
    ],
    faqs: [
      { question: 'How long does server provisioning take?', answer: 'Payment creates the order. Staff deliver credentials until a node adapter is assigned. This copy does not publish a hardware-swap or racking clock.' },
      { question: 'Can I customize the hardware?', answer: 'Yes. Contact sales for custom CPU, RAM, storage, and GPU configurations. Those builds are quotes until they are added to the plan registry.' },
      { question: 'Is remote management included?', answer: 'The catalog lists an IPMI or KVM console. The portal shows a console URL only after fulfillment binds one.' },
    ],
    seoMeta: {
      title: 'Dedicated Metal India — Catalog SKU, INR+GST | VaultHost',
      description: 'Dedicated Metal from the VaultHost plan registry. INR plus GST checkout, India GA location ids, and staff fulfillment until a node adapter is assigned.',
      keywords: ['dedicated server India', 'bare metal server', 'VaultHost dedicated metal', 'INR GST dedicated hosting'],
      canonical: 'https://www.elsxglobal.com/vaulthost/dedicated/',
    },
  },
  {
    slug: 'ssl',
    name: 'SSL Certificates',
    tagline: 'Secure your site with trusted SSL',
    description: 'SSL request SKUs from the plan registry. Issuance timing is confirmed after the hostname is assigned.',
    icon: 'Shield',
    heroImage: '',
    highlights: [
      'TLS after issuance',
      'Browser trust depends on the issued certificate',
      'HTTPS is a transport control, not an SEO SLA',
      'Compatibility is not published as a percentage',
      'Re-issuance follows the purchased SSL SKU',
      'All sales final (non-refundable orders)',
    ],
    features: [
      { label: 'Domain Validation', description: 'DV issuance timing is confirmed after the hostname is assigned.' },
      { label: 'Wildcard Support', description: 'Wildcard coverage is a staff request. A wildcard SKU is not sold as unlimited on this leftover note.' },
      { label: 'EV Validation', description: 'EV is quoted when organization validation is available.' },
      { label: 'HTTPS', description: 'HTTPS encrypts transport. A search-ranking boost is not claimed.' },
    ],
    faqs: [
      { question: 'How long does SSL issuance take?', answer: 'Issuance timing is confirmed after the hostname is assigned. A minutes SLA is not published.' },
      { question: 'Can I get a wildcard SSL?', answer: 'Wildcard coverage is a staff request on a paid service. See the wildcard SSL page.' },
      { question: 'Do you offer EV certificates?', answer: 'EV is quoted when organization validation is available.' },
    ],
    seoMeta: {
      title: 'SSL Certificates India — Registry SKU notes | VaultHost',
      description: 'SSL request SKUs from the plan registry. Live INR prices come from checkout.',
      keywords: ['ssl certificate india', 'VaultHost SSL', 'wildcard SSL request'],
      canonical: 'https://elsxglobal.com/vaulthost/ssl',
    },
  },
];

export function getTierBySlug(slug: string): HostingTier | undefined {
  return hostingTiers.find((t) => t.slug === slug);
}

export const validTierSlugs = hostingTiers.map((t) => t.slug);
