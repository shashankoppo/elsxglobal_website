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
    description: 'Affordable, reliable hosting with cPanel, free SSL, and 1-click app installers. Ideal for blogs, portfolios, and small business websites.',
    icon: 'Globe',
    heroImage: '',
    highlights: [
      'Free SSL certificate included',
      'cPanel access with 1-click app installer',
      'Free domain with annual plans',
      '99.99% uptime SLA',
      'Daily backups included',
      '24/7 human support',
    ],
    features: [
      { label: 'NVMe SSD Storage', description: 'All shared plans use NVMe SSD storage for 10x faster I/O than traditional SSDs.' },
      { label: 'CDN included', description: 'Global CDN included on paid hosting plans for faster page loads worldwide.' },
      { label: 'Unlimited Bandwidth', description: 'No bandwidth caps on Business and Enterprise plans.' },
      { label: '1-Click Installer', description: 'Install WordPress, Joomla, Drupal, and 400+ apps with one click.' },
    ],
    faqs: [
      { question: 'Can I host multiple websites on shared hosting?', answer: 'Yes. The Business plan supports 10 websites and the Enterprise plan supports unlimited websites.' },
      { question: 'Do you offer a money-back guarantee?', answer: 'No. All VaultHost orders are non-refundable once placed. Contact sales before purchase if you need help choosing a plan.' },
      { question: 'Is SSH access available?', answer: 'Yes, SSH access is included on all shared hosting plans for secure file management.' },
    ],
    seoMeta: {
      title: 'Shared Hosting India — Fast, Reliable, Enterprise | VaultHost',
      description: 'Enterprise shared hosting with NVMe SSD, free SSL, control panel, and 24/7 support. Plans from ₹790/mo. All sales final.',
      keywords: ['shared hosting India', 'managed shared hosting', 'cPanel hosting India', 'best shared hosting'],
      canonical: 'https://elsxglobal.com/vaulthost/shared',
    },
  },
  {
    slug: 'wordpress',
    name: 'WordPress Hosting',
    tagline: 'Optimized for speed, built for scale',
    description: 'Managed WordPress hosting with automatic updates, daily backups, staging environments, and WP-CLI. Built on our NVMe infrastructure for blazing-fast page loads.',
    icon: 'FileText',
    heroImage: '',
    highlights: [
      'Automatic WordPress core updates',
      '1-click staging environments',
      'Daily backups with 30-day retention',
      'WP-CLI pre-installed',
      'Free SSL and CDN',
      'Built-in caching (LiteSpeed)',
    ],
    features: [
      { label: 'LiteSpeed Cache', description: 'Built-in LiteSpeed Cache plugin for 3x faster page loads than Apache.' },
      { label: 'Staging Sites', description: 'Create a staging copy of your site to test changes before going live.' },
      { label: 'Automatic Updates', description: 'WordPress core, themes, and plugins update automatically with rollback support.' },
      { label: 'WP-CLI', description: 'Manage WordPress from the command line with pre-installed WP-CLI.' },
    ],
    faqs: [
      { question: 'Can I migrate my existing WordPress site for free?', answer: 'Yes. Our white-glove migration team migrates your WordPress site at no cost with all annual plans.' },
      { question: 'Do you support WooCommerce?', answer: 'Yes, all WordPress plans fully support WooCommerce with optimized server configurations.' },
      { question: 'How many WordPress sites can I install?', answer: 'WP Agency plan supports unlimited WordPress installations with white-label options.' },
    ],
    seoMeta: {
      title: 'Managed WordPress Hosting India — Fast & Secure | VaultHost',
      description: 'Managed WordPress hosting with LiteSpeed caching, staging, daily backups, and free migration. Plans from ₹1,490/mo.',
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
    description: 'Cloud hosting with automatic scaling, high availability, and 99.99% SLA. Deploy across multiple regions with one click.',
    icon: 'Cloud',
    heroImage: '',
    highlights: [
      'Automatic vertical and horizontal scaling',
      'Multi-region deployment',
      '99.99% SLA with N+1 redundancy',
      'Built-in WAF and DDoS protection',
      'Load balancer included',
      'API-driven infrastructure',
    ],
    features: [
      { label: 'Auto-Scaling', description: 'CPU and RAM scale automatically based on traffic. Pay only for what you use.' },
      { label: 'Multi-Region', description: 'Deploy across Pune, Delhi NCR, and Mumbai with automatic failover.' },
      { label: 'Load Balancer', description: 'Built-in load balancer distributes traffic across your instances.' },
      { label: 'WAF', description: 'Web Application Firewall with OWASP rules protects against SQL injection, XSS, and more.' },
    ],
    faqs: [
      { question: 'How does auto-scaling work?', answer: 'When your traffic spikes, we automatically add more CPU and RAM. When traffic drops, resources scale down. You pay for actual usage.' },
      { question: 'Can I deploy in multiple regions?', answer: 'Yes. Cloud Pro and Enterprise plans support multi-region deployment with automatic DNS failover.' },
      { question: 'Is there a long-term contract?', answer: 'No. Cloud hosting is pay-as-you-go with no lock-in. You can cancel anytime.' },
    ],
    seoMeta: {
      title: 'Cloud Hosting India — Auto-Scaling, Multi-Region | VaultHost',
      description: 'Enterprise cloud hosting with auto-scaling, multi-region deployment, WAF, and 99.99% SLA. Plans from Rs 3,499/mo.',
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
    description: 'Protect your visitors and boost your SEO with industry-standard 256-bit SSL certificates. Domain validation in minutes, browser-trusted across all devices.',
    icon: 'Shield',
    heroImage: '',
    highlights: [
      '256-bit encryption',
      'Browser padlock & trust seal',
      'SEO ranking boost',
      '99.9% browser compatibility',
      'Free re-issuance anytime',
      'All sales final (non-refundable orders)',
    ],
    features: [
      { label: 'Domain Validation', description: 'DV certificates issued within minutes — no paperwork required.' },
      { label: 'Wildcard Support', description: 'Wildcard SSL covers unlimited subdomains with one certificate.' },
      { label: 'EV Validation', description: 'Extended Validation certificates display your company name in the browser.' },
      { label: 'SEO Boost', description: 'Google prioritizes HTTPS sites in search rankings. SSL gives you an edge.' },
    ],
    faqs: [
      { question: 'How long does SSL issuance take?', answer: 'Domain-validated SSL certificates are issued within minutes.' },
      { question: 'Can I get a wildcard SSL?', answer: 'Yes, wildcard SSL covers all subdomains. See our Wildcard SSL page.' },
      { question: 'Do you offer EV certificates?', answer: 'Yes, Extended Validation certificates are available with organization validation.' },
    ],
    seoMeta: {
      title: 'SSL Certificates India — Comodo, Wildcard, EV SSL | VaultHost',
      description: 'Secure your website with trusted SSL certificates. 256-bit encryption, browser padlock, SEO boost. From Rs 99/mo.',
      keywords: ['ssl certificate india', 'comodo ssl', 'wildcard ssl', 'ev ssl', 'cheap ssl'],
      canonical: 'https://elsxglobal.com/vaulthost/ssl',
    },
  },
];

export function getTierBySlug(slug: string): HostingTier | undefined {
  return hostingTiers.find((t) => t.slug === slug);
}

export const validTierSlugs = hostingTiers.map((t) => t.slug);
