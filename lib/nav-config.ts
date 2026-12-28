import {
  Server, Globe, Database, Cpu, Cloud, Mail, Layout, KeyRound,
  ShoppingCart, Plus, Building2, MapPin, BookOpen, FileText, Users,
  Phone, Briefcase, ShieldCheck, Zap, Network, HardDrive, Lock,
  Layers, Boxes, Monitor, Brain, Bot, Eye, Smartphone, RefreshCw,
  Scale, GitBranch, BarChart3, MessageSquare, Headphones, Handshake, type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  href: string;
  desc: string;
  icon: LucideIcon;
}

export interface NavColumn {
  heading: string;
  items: NavItem[];
}

export interface NavMenu {
  columns: NavColumn[];
  footerLink: { label: string; href: string };
}

export const ENTERPRISE_MENU: NavMenu = {
  columns: [
    {
      heading: 'Development',
      items: [
        { label: 'Start a project', href: '/start', desc: 'Software, website, or email brief', icon: FileText },
        { label: 'Custom Software', href: '/software', desc: 'Enterprise applications', icon: FileText },
        { label: 'Website Development', href: '/website-development', desc: 'Web & e-commerce', icon: Globe },
        { label: 'Mobile Apps', href: '/services/custom-software/mobile-apps', desc: 'iOS & Android', icon: Smartphone },
        { label: 'SaaS Architecture', href: '/services/custom-software/saas-architecture', desc: 'Multi-tenant platforms', icon: Layers },
      ],
    },
    {
      heading: 'AI & Intelligence',
      items: [
        { label: 'AI & Machine Learning', href: '/ai-solutions', desc: 'Predictive analytics', icon: Cpu },
        { label: 'Predictive Analytics', href: '/services/ai-ml/predictive-analytics', desc: 'Forecast & BI', icon: Brain },
        { label: 'Generative AI & LLM', href: '/services/ai-ml/generative-ai', desc: 'Custom LLM pipelines', icon: Bot },
        { label: 'Computer Vision', href: '/services/ai-ml/computer-vision', desc: 'Object detection', icon: Eye },
      ],
    },
    {
      heading: 'Cloud & DevOps',
      items: [
        { label: 'Cloud Infrastructure', href: '/cloud', desc: 'Hosting and inventory desks', icon: Cloud },
        { label: 'Kubernetes', href: '/services/cloud-devops/kubernetes', desc: 'Namespace inventory; no live cluster', icon: Boxes },
        { label: 'Cloud Migration', href: '/services/cloud-devops/migration', desc: 'No migration SKU; host then staff conversation', icon: RefreshCw },
        { label: 'Cybersecurity', href: '/services/cloud-devops/cybersecurity', desc: 'WAF policy and tickets; no 24/7 SOC', icon: ShieldCheck },
      ],
    },
    {
      heading: 'Enterprise Systems',
      items: [
        { label: 'ERP & CRM', href: '/erp-crm', desc: 'Custom ERP and CRM delivery', icon: Database },
        { label: 'ERP integration', href: '/services/erp-crm/sap-integration', desc: 'Connect existing ERP systems', icon: Database },
        { label: 'CRM customization', href: '/services/erp-crm/salesforce', desc: 'Sales and service CRM work', icon: Database },
        { label: 'Consulting', href: '/services/digital-transformation/consulting', desc: 'Tech advisory', icon: Briefcase },
        { label: 'Legacy Modernization', href: '/services/digital-transformation/legacy-modernization', desc: 'Monolith refactoring', icon: RefreshCw },
      ],
    },
  ],
  footerLink: { label: 'View All Enterprise Services', href: '/services' },
};

export const VAULTHOST_MENU: NavMenu = {
  columns: [
    {
      heading: 'Compute',
      items: [
        { label: 'VaultWorkers', href: '/vaulthost/workers', desc: 'Worker inventory; runtime on the desk', icon: Zap },
        { label: 'Serverless', href: '/vaulthost/serverless', desc: 'Workers, Pages, and Queues desks', icon: Cloud },
        { label: 'Containers', href: '/vaulthost/containers', desc: 'Namespace inventory; no live cluster', icon: Boxes },
        { label: 'VPS Hosting', href: '/vaulthost/vps', desc: 'Catalog SKUs, staff fulfillment', icon: Cpu },
        { label: 'Dedicated Metal', href: '/vaulthost/dedicated', desc: 'Catalog SKU, staff fulfillment', icon: Server },
        { label: 'VaultPages', href: '/vaulthost/pages', desc: 'Project inventory; queued deploy', icon: Layout },
        { label: 'Cloud Hosting', href: '/vaulthost/cloud', desc: 'Signed-in inventory desks', icon: Cloud },
        { label: 'Shared Hosting', href: '/vaulthost/shared', desc: 'Catalog SKUs, staff fulfillment', icon: Globe },
        { label: 'WordPress', href: '/vaulthost/wordpress', desc: 'Catalog SKU, staff fulfillment', icon: Database },
        { label: 'Website Builder', href: '/vaulthost/website-builder', desc: 'Registry SKU, staff provision until GA', icon: Layout },
        { label: 'Email Hosting', href: '/vaulthost/email', desc: 'Registry SKUs, mailboxes after credentials', icon: Mail },
      ],
    },
    {
      heading: 'Storage & Data',
      items: [
        { label: 'VaultBase', href: '/vaulthost/managed-supabase', desc: 'No VaultBase SKU; managed-db inventory', icon: Database },
        { label: 'Object Storage', href: '/vaulthost/storage', desc: 'Account file store on this deployment', icon: HardDrive },
        { label: 'Backup retainer', href: '/vaulthost/backup', desc: 'Staff-scoped retainer; no snapshot fleet', icon: HardDrive },
        { label: 'KV Store', href: '/vaulthost/kv', desc: 'Account key-value; not edge KV', icon: Database },
        { label: 'Database SQL', href: '/vaulthost/database', desc: 'Connection fields and query status', icon: Database },
        { label: 'Vectorize', href: '/vaulthost/vectorize', desc: 'No vector SKU; AI Gateway and DB inventory', icon: Brain },
        { label: 'Queues', href: '/vaulthost/queues', desc: 'Queue inventory; broker on the desk', icon: Layers },
        { label: 'Managed DB', href: '/vaulthost/managed-databases', desc: 'Postgres and MySQL inventory', icon: Database },
      ],
    },
    {
      heading: 'Network & Security',
      items: [
        { label: 'VaultCDN', href: '/vaulthost/cdn', desc: 'Origin, domain, and cache TTL inventory', icon: Globe },
        { label: 'VaultWAF', href: '/vaulthost/waf', desc: 'Detect or block policy inventory', icon: ShieldCheck },
        { label: 'Onion hosting', href: '/vaulthost/onion', desc: 'Staff-recorded hostname inventory', icon: Lock },
        { label: 'DNS', href: '/vaulthost/dns', desc: 'Zone inventory; registrar delegation', icon: Network },
        { label: 'DDoS Protection', href: '/vaulthost/ddos', desc: 'Incident tickets, no published capacity', icon: ShieldCheck },
        { label: 'Load Balancer', href: '/vaulthost/load-balancer', desc: 'No LB SKU; hosting and CDN inventory', icon: Network },
        { label: 'Tunnel', href: '/vaulthost/tunnel', desc: 'Hashed token once; connector required', icon: Lock },
        { label: 'Bot Management', href: '/vaulthost/bot-management', desc: 'No bot SKU; WAF policy inventory', icon: Bot },
        { label: 'Zero Trust', href: '/vaulthost/zero-trust', desc: 'No ZT SKU; session, MFA, and org IAM', icon: ShieldCheck },
        { label: 'SSL Certificates', href: '/vaulthost/ssl', desc: 'Request on a paid service', icon: KeyRound },
      ],
    },
    {
      heading: 'AI Platform',
      items: [
        { label: 'AI Gateway', href: '/vaulthost/ai-gateway', desc: 'Account keys; completions after probe', icon: Brain },
        { label: 'AI Inference', href: '/vaulthost/inference', desc: 'Completions after a live probe', icon: Cpu },
        { label: 'AI Pipelines', href: '/vaulthost/ai-pipelines', desc: 'No pipeline SKU; AI Gateway desk', icon: Bot },
        { label: 'AI Ops', href: '/vaulthost/ai-ops', desc: 'No ops SKU; Gateway and dual-control', icon: Zap },
      ],
    },
    {
      heading: 'Developer & SaaS Tools',
      items: [
        { label: 'VaultGit', href: '/vaulthost/vaultgit', desc: 'No git SKU; Pages git inventory', icon: GitBranch },
        { label: 'VaultAutomation', href: '/vaulthost/vaultautomation', desc: 'No automation SKU; dual-control and retainers', icon: Zap },
        { label: 'VaultAnalytics', href: '/vaulthost/vaultanalytics', desc: 'First-party event ingest and stored counts', icon: BarChart3 },
        { label: 'VaultChat', href: '/vaulthost/vaultchat', desc: 'No chat SKU; tickets and assistants', icon: MessageSquare },
        { label: 'Stream (Video)', href: '/vaulthost/stream', desc: 'No stream SKU; storage and CDN inventory', icon: Monitor },
        { label: 'Images', href: '/vaulthost/images', desc: 'No images SKU; storage and CDN inventory', icon: Eye },
        { label: 'Email forwarding', href: '/vaulthost/email-routing', desc: 'Mailbox forwards after credentials', icon: Mail },
        { label: 'Monitoring', href: '/vaulthost/monitoring', desc: 'Status probes and honest telemetry', icon: Monitor },
        { label: 'CI/CD', href: '/vaulthost/ci-cd', desc: 'No pipeline SKU; Pages git inventory', icon: RefreshCw },
        { label: 'Domains', href: '/vaulthost/domains', desc: 'Catalog TLD checkout', icon: ShoppingCart },
      ],
    },
    {
      heading: 'Resources',
      items: [
        { label: 'Compare Plans', href: '/vaulthost/compare', desc: 'Catalog and shipped desks', icon: Server },
        { label: 'Pricing', href: '/vaulthost/pricing', desc: 'All plans', icon: Zap },
        { label: 'All services', href: '/vaulthost/services', desc: 'Grouped shipped landings', icon: Layers },
        { label: 'Deal rooms', href: '/vaulthost/deal-room', desc: 'Signed-in notes; files on storage', icon: Lock },
        { label: 'Reseller', href: '/vaulthost/reseller', desc: 'Staff-authorized office; list-price storefront', icon: Users },
        { label: 'Partner API', href: '/vaulthost/partner-api', desc: 'Hashed keys after staff authorize', icon: KeyRound },
        { label: 'Partners', href: '/partners', desc: 'Apply, then staff authorize', icon: Handshake },
        { label: 'Retainers', href: '/vaulthost/retainers', desc: 'Staff-hour SKUs; portal ledger', icon: Headphones },
        { label: 'Knowledge Base', href: '/vaulthost/kb', desc: 'Guides', icon: BookOpen },
        { label: 'SOPs', href: '/sops', desc: 'Customer, partner, and staff procedures', icon: FileText },
        { label: 'Manuals', href: '/manuals', desc: 'How to use shipped products', icon: BookOpen },
        { label: 'Data Centers', href: '/vaulthost/data-centers', desc: 'India GA checkout and labels', icon: MapPin },
        { label: 'Status', href: '/vaulthost/status', desc: 'Live probes', icon: Zap },
        { label: 'Migration', href: '/vaulthost/migration', desc: 'No migration SKU; host then staff conversation', icon: RefreshCw },
        { label: 'Security', href: '/vaulthost/security', desc: 'Shipped desks; ISO 27001-aligned', icon: ShieldCheck },
        { label: 'SLA', href: '/vaulthost/legal/sla', desc: '99.9% target', icon: Scale },
      ],
    },
  ],
  footerLink: { label: 'Explore All VaultHost Products', href: '/vaulthost/services' },
};


export const INDUSTRIES_MENU: NavMenu = {
  columns: [
    {
      heading: 'Verticals',
      items: [
        { label: 'Healthcare & Pharma', href: '/industries/healthcare-pharma', desc: 'Regulated delivery', icon: ShieldCheck },
        { label: 'Fintech & Banking', href: '/industries/fintech-banking', desc: 'Payments and BFSI systems', icon: Database },
        { label: 'E-commerce & Retail', href: '/industries/e-commerce-retail', desc: 'Headless commerce', icon: ShoppingCart },
        { label: 'Logistics & Supply Chain', href: '/industries/logistics-supply-chain', desc: 'Fleet & WMS', icon: Network },
        { label: 'Manufacturing & IoT', href: '/industries/manufacturing-iot', desc: 'Shop floor IoT', icon: Cpu },
      ],
    },
    {
      heading: 'More Industries',
      items: [
        { label: 'Manufacturing', href: '/industries/manufacturing', desc: 'Industry 4.0', icon: Building2 },
        { label: 'Healthcare', href: '/industries/healthcare', desc: 'EMR & telemedicine', icon: ShieldCheck },
        { label: 'Financial Services', href: '/industries/financial-services', desc: 'Fintech & banking', icon: Database },
        { label: 'Retail', href: '/industries/retail', desc: 'Omnichannel', icon: ShoppingCart },
        { label: 'Logistics', href: '/industries/logistics', desc: 'Fleet & warehouse', icon: Network },
        { label: 'Real Estate', href: '/industries/real-estate', desc: 'Property mgmt', icon: Building2 },
        { label: 'Education', href: '/industries/education', desc: 'EdTech & LMS', icon: BookOpen },
        { label: 'Startups', href: '/industries/startups', desc: 'MVP & scale', icon: Zap },
      ],
    },
    {
      heading: 'Locations',
      items: [
        { label: 'Jabalpur', href: '/locations/jabalpur', desc: 'Registered office', icon: MapPin },
        { label: 'Mumbai', href: '/locations/mumbai', desc: 'Maharashtra', icon: MapPin },
        { label: 'Bangalore', href: '/locations/bangalore', desc: 'Karnataka', icon: MapPin },
        { label: 'Pune', href: '/locations/pune', desc: 'Engineering', icon: MapPin },
        { label: 'Gurgaon', href: '/locations/gurgaon', desc: 'North India', icon: MapPin },
        { label: 'Dubai', href: '/locations/dubai', desc: 'UAE advisory', icon: MapPin },
        { label: 'Singapore', href: '/locations/singapore', desc: 'APAC advisory', icon: MapPin },
        { label: 'All Locations', href: '/locations', desc: 'Published offices', icon: Globe },
      ],
    },
  ],
  footerLink: { label: 'View All Industries', href: '/industries' },
};

export const COMPANY_MENU: NavMenu = {
  columns: [
    {
      heading: 'Company',
      items: [
        { label: 'About Us', href: '/about', desc: 'Our story & mission', icon: Users },
        { label: 'Case Studies', href: '/case-studies', desc: 'Solution briefs', icon: FileText },
        { label: 'Careers', href: '/careers', desc: 'Open roles when hiring', icon: Briefcase },
        { label: 'Contact', href: '/contact', desc: 'Get in touch', icon: Phone },
      ],
    },
    {
      heading: 'Resources',
      items: [
        { label: 'Pricing', href: '/pricing', desc: 'Transparent INR tiers', icon: Zap },
        { label: 'VaultHost Pricing', href: '/vaulthost/pricing', desc: 'Cloud & VPS plans', icon: Server },
        { label: 'Blog', href: '/blog', desc: 'Insights & articles', icon: BookOpen },
        { label: 'Resources Hub', href: '/resources', desc: 'Published guides', icon: FileText },
        { label: 'Compare Services', href: '/compare', desc: 'Find your fit', icon: Server },
        { label: 'Why VaultHost', href: '/why-vaulthost', desc: 'Operating model, not a price smear', icon: Server },
        { label: 'Partners', href: '/partners', desc: 'Apply, then staff authorize', icon: Handshake },
      ],
    },
  ],
  footerLink: { label: 'About EvolucentSphere', href: '/about' },
};

export const NAV_PILLARS: { label: string; href: string; menu: NavMenu }[] = [
  { label: 'Enterprise Services', href: '/services', menu: ENTERPRISE_MENU },
  { label: 'VaultHost', href: '/vaulthost', menu: VAULTHOST_MENU },
  { label: 'Industries & Locations', href: '/industries', menu: INDUSTRIES_MENU },
  { label: 'Company & Resources', href: '/about', menu: COMPANY_MENU },
];

export const ALL_NAV_ITEMS = NAV_PILLARS.flatMap((p) =>
  p.menu.columns.flatMap((col) =>
    col.items.map((item) => ({
      ...item,
      category: `${p.label} / ${col.heading}`,
    }))
  )
);
