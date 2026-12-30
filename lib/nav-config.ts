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
        { label: 'VaultWorkers', href: '/vaulthost/workers', desc: 'Manage worker functions and routes', icon: Zap },
        { label: 'Serverless', href: '/vaulthost/serverless', desc: 'Workers, Pages, and Queues', icon: Cloud },
        { label: 'Containers', href: '/vaulthost/containers', desc: 'Organize container workloads', icon: Boxes },
        { label: 'VPS Hosting', href: '/vaulthost/vps', desc: 'Virtual servers for apps and sites', icon: Cpu },
        { label: 'Dedicated Metal', href: '/vaulthost/dedicated', desc: 'Single-tenant physical servers', icon: Server },
        { label: 'VaultPages', href: '/vaulthost/pages', desc: 'Git-connected site projects', icon: Layout },
        { label: 'Cloud Hosting', href: '/vaulthost/cloud', desc: 'All cloud services in one place', icon: Cloud },
        { label: 'Shared Hosting', href: '/vaulthost/shared', desc: 'Simple hosting for websites', icon: Globe },
        { label: 'WordPress', href: '/vaulthost/wordpress', desc: 'Managed WordPress hosting', icon: Database },
        { label: 'Website Builder', href: '/vaulthost/website-builder', desc: 'Build a site with our team', icon: Layout },
        { label: 'Email Hosting', href: '/vaulthost/email', desc: 'Mailboxes on your own domain', icon: Mail },
      ],
    },
    {
      heading: 'Storage & Data',
      items: [
        { label: 'VaultBase', href: '/vaulthost/managed-supabase', desc: 'App backend on managed databases', icon: Database },
        { label: 'Object Storage', href: '/vaulthost/storage', desc: 'Store and serve files', icon: HardDrive },
        { label: 'Backup retainer', href: '/vaulthost/backup', desc: 'Managed backup service', icon: HardDrive },
        { label: 'KV Store', href: '/vaulthost/kv', desc: 'Key-value storage for app config', icon: Database },
        { label: 'Database SQL', href: '/vaulthost/database', desc: 'SQL connections and queries', icon: Database },
        { label: 'Vectorize', href: '/vaulthost/vectorize', desc: 'Embeddings with AI Gateway and databases', icon: Brain },
        { label: 'Queues', href: '/vaulthost/queues', desc: 'Message queues for background work', icon: Layers },
        { label: 'Managed DB', href: '/vaulthost/managed-databases', desc: 'PostgreSQL and MySQL databases', icon: Database },
      ],
    },
    {
      heading: 'Network & Security',
      items: [
        { label: 'VaultCDN', href: '/vaulthost/cdn', desc: 'Caching rules for your origins', icon: Globe },
        { label: 'VaultWAF', href: '/vaulthost/waf', desc: 'Web protection policies', icon: ShieldCheck },
        { label: 'Onion hosting', href: '/vaulthost/onion', desc: 'Onion hostname setup', icon: Lock },
        { label: 'DNS', href: '/vaulthost/dns', desc: 'DNS zones and records', icon: Network },
        { label: 'DDoS Protection', href: '/vaulthost/ddos', desc: 'Protection plans and incident response', icon: ShieldCheck },
        { label: 'Load Balancer', href: '/vaulthost/load-balancer', desc: 'Traffic distribution guidance', icon: Network },
        { label: 'Tunnel', href: '/vaulthost/tunnel', desc: 'Connect private services securely', icon: Lock },
        { label: 'Bot Management', href: '/vaulthost/bot-management', desc: 'Bot controls through WAF policies', icon: Bot },
        { label: 'Zero Trust', href: '/vaulthost/zero-trust', desc: 'MFA and team access controls', icon: ShieldCheck },
        { label: 'SSL Certificates', href: '/vaulthost/ssl', desc: 'HTTPS certificates for your sites', icon: KeyRound },
      ],
    },
    {
      heading: 'AI Platform',
      items: [
        { label: 'AI Gateway', href: '/vaulthost/ai-gateway', desc: 'One API for AI model access', icon: Brain },
        { label: 'AI Inference', href: '/vaulthost/inference', desc: 'Run AI model requests', icon: Cpu },
        { label: 'AI Pipelines', href: '/vaulthost/ai-pipelines', desc: 'AI workflows on AI Gateway', icon: Bot },
        { label: 'AI Ops', href: '/vaulthost/ai-ops', desc: 'Governed AI operations', icon: Zap },
      ],
    },
    {
      heading: 'Developer & SaaS Tools',
      items: [
        { label: 'VaultGit', href: '/vaulthost/vaultgit', desc: 'Connect your Git repositories', icon: GitBranch },
        { label: 'VaultAutomation', href: '/vaulthost/vaultautomation', desc: 'Managed automation services', icon: Zap },
        { label: 'VaultAnalytics', href: '/vaulthost/vaultanalytics', desc: 'First-party product analytics', icon: BarChart3 },
        { label: 'VaultChat', href: '/vaulthost/vaultchat', desc: 'Support conversations and assistants', icon: MessageSquare },
        { label: 'Stream (Video)', href: '/vaulthost/stream', desc: 'Video hosting with storage and CDN', icon: Monitor },
        { label: 'Images', href: '/vaulthost/images', desc: 'Image hosting with storage and CDN', icon: Eye },
        { label: 'Email forwarding', href: '/vaulthost/email-routing', desc: 'Forward mail to any inbox', icon: Mail },
        { label: 'Monitoring', href: '/vaulthost/monitoring', desc: 'Service health and monitoring', icon: Monitor },
        { label: 'CI/CD', href: '/vaulthost/ci-cd', desc: 'Deployment workflows with Pages', icon: RefreshCw },
        { label: 'Domains', href: '/vaulthost/domains', desc: 'Search and register domains', icon: ShoppingCart },
      ],
    },
    {
      heading: 'Resources',
      items: [
        { label: 'Compare Plans', href: '/vaulthost/compare', desc: 'Compare plans side by side', icon: Server },
        { label: 'Pricing', href: '/vaulthost/pricing', desc: 'All plans', icon: Zap },
        { label: 'All services', href: '/vaulthost/services', desc: 'Browse every product', icon: Layers },
        { label: 'Deal rooms', href: '/vaulthost/deal-room', desc: 'Private deal collaboration', icon: Lock },
        { label: 'Reseller', href: '/vaulthost/reseller', desc: 'Sell hosting under your brand', icon: Users },
        { label: 'Partner API', href: '/vaulthost/partner-api', desc: 'API access for partners', icon: KeyRound },
        { label: 'Partners', href: '/partners', desc: 'Join the partner program', icon: Handshake },
        { label: 'Retainers', href: '/vaulthost/retainers', desc: 'Ongoing engineering support', icon: Headphones },
        { label: 'Knowledge Base', href: '/vaulthost/kb', desc: 'Guides', icon: BookOpen },
        { label: 'SOPs', href: '/sops', desc: 'Operating procedures', icon: FileText },
        { label: 'Manuals', href: '/manuals', desc: 'Product user guides', icon: BookOpen },
        { label: 'Data Centers', href: '/vaulthost/data-centers', desc: 'Hosting locations', icon: MapPin },
        { label: 'Status', href: '/vaulthost/status', desc: 'Live probes', icon: Zap },
        { label: 'Migration', href: '/vaulthost/migration', desc: 'Move your site with our team', icon: RefreshCw },
        { label: 'Security', href: '/vaulthost/security', desc: 'Security practices, ISO 27001-aligned', icon: ShieldCheck },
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
        { label: 'Manufacturing', href: '/industries/manufacturing-iot', desc: 'Industry 4.0', icon: Building2 },
        { label: 'Healthcare', href: '/industries/healthcare-pharma', desc: 'EMR & telemedicine', icon: ShieldCheck },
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
