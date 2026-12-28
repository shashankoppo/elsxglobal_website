/**
 * Dedicated ELSxGlobal service landings that used to share the generic catch-all template.
 */

import type { ServiceLanding } from '@/lib/seo/service-catalog'

export const MARKETING_SERVICE_LANDINGS: readonly ServiceLanding[] = [
  {
    slug: 'services-tech',
    path: '/services/tech',
    group: 'enterprise',
    title: 'ELSxTech services — custom software, AI, cloud desks, and security tickets',
    description:
      'ELSxTech delivery page for custom software, generative AI, mobile apps, SaaS architecture, VaultHost plan-scoped hosting, and cybersecurity desks. No 24/7 SOC SKU. Hosting checkout stays on VaultHost INR plans.',
    keywords: [
      'ELSxTech services',
      'custom software development India',
      'enterprise AI integration',
      'cloud DevOps consulting',
      'WAF policy desks',
    ],
    eyebrow: 'ELSxTech',
    headline: 'Engineering services with shipped desks, not a generic four-pillar brochure.',
    intro:
      'This page is the ELSxTech services landing. It maps software, AI, cloud, and security work to published VaultHost SKUs and staff-scoped retainers. A contact lead is a conversation, not a provisioned server.',
    maturity: 'ga',
    honesty:
      'Cloud work is scoped to published VaultHost plans and India GA checkout ids. There is no live global fleet claim and no 24/7 SOC product.',
    features: [
      { title: 'Custom software', body: 'Web, mobile, and SaaS architecture landings sit under /services/custom-software. Delivery is scoped per engagement.' },
      { title: 'AI and ML', body: 'Generative AI, predictive analytics, and computer vision pages describe supervised systems. Unsupervised autopilot is not sold.' },
      { title: 'Cloud and hosting', body: 'Destination hosting uses VaultHost plan-registry SKUs. Migration is a staff conversation after a destination SKU exists.' },
      { title: 'Security desks', body: 'WAF policy inventory, session IAM, and incident tickets. Pentest SKU and 24/7 SOC are not published.' },
    ],
    steps: [
      { name: 'Pick the workstream', text: 'Open the child landing that matches software, AI, cloud, or security.' },
      { name: 'Buy hosting if needed', text: 'If the project needs a server, checkout a VaultHost SKU in INR. Tax follows the buyer billing country.' },
      { name: 'Scope staff hours', text: 'Engineering beyond a catalog SKU is a retainer or quoted engagement from /contact.' },
    ],
    faqs: [
      {
        question: 'Is /services/tech the same page as /elsxtech?',
        answer: 'No. /elsxtech is the division hub. This URL is the services landing that the /services hub links for ELSxTech workstreams.',
      },
      {
        question: 'Can I buy a 24/7 SOC here?',
        answer: 'No. Security work uses WAF policy desks, session IAM, incident tickets, and retainers. A 24/7 SOC SKU is not published.',
      },
      {
        question: 'Where do hosting prices come from?',
        answer: 'VaultHost list prices come from the plan registry in paise. Tax follows the buyer billing country at checkout.',
      },
    ],
    primaryCta: { href: '/contact/', label: 'Scope an ELSxTech engagement' },
    secondaryCta: { href: '/elsxtech/', label: 'Open the ELSxTech division' },
    related: ['/elsxtech', '/software', '/services/custom-software', '/services/ai-ml/generative-ai', '/cloud', '/cybersecurity', '/vaulthost/pricing'],
  },
  {
    slug: 'services-bpo',
    path: '/services/bpo',
    group: 'enterprise',
    title: 'ELSxBPO services — support desks, helpdesk, and back-office operations',
    description:
      'ELSxBPO services landing for omnichannel support, technical helpdesk, data processing, and content operations. Coverage hours are scoped per engagement. No published always-on floor.',
    keywords: ['ELSxBPO services', 'business process outsourcing India', 'technical helpdesk', 'back office operations'],
    eyebrow: 'ELSxBPO',
    headline: 'Operations support scoped per engagement. Hours are not invented on this page.',
    intro:
      'This is the dedicated ELSxBPO services landing linked from /services. It describes support, helpdesk, and back-office work. Seat counts and 24/7 coverage are quoted after scoping.',
    maturity: 'ga',
    honesty: 'Coverage hours, languages, and seat counts are engagement terms. This page does not publish a staffed floor size.',
    features: [
      { title: 'Customer support', body: 'Email, chat, and voice coverage is scoped in the statement of work. Channels not in that scope stay off.' },
      { title: 'Technical helpdesk', body: 'Ticket triage for product and hosting customers can sit beside VaultHost portal support. It is not a 24/7 SOC.' },
      { title: 'Back-office processing', body: 'Data entry, document handling, and content operations are quoted. Sample SLAs are not published here.' },
      { title: 'Quality notes', body: 'QA sampling and reporting cadence are agreed per engagement. This landing does not invent a CSAT score.' },
    ],
    steps: [
      { name: 'Describe the queue', text: 'Tell sales the channels, hours, and languages you need.' },
      { name: 'Scope the desk', text: 'Staff confirm coverage, tooling, and reporting before work starts.' },
      { name: 'Start on the agreed hours', text: 'Operations begin on the scoped roster. This page does not auto-provision a contact center.' },
    ],
    faqs: [
      {
        question: 'Does ELSxBPO publish 24/7 coverage?',
        answer: 'No. Hours are scoped per engagement. Ask sales for the roster that matches your queue.',
      },
      {
        question: 'Is this the same as /elsxbpo?',
        answer: 'No. /elsxbpo is the division hub. /services/bpo is the services landing linked from the services catalog.',
      },
      {
        question: 'Can BPO work include VaultHost tickets?',
        answer: 'Yes, when the engagement says so. Customer hosting tickets still live on the signed-in portal support desk.',
      },
    ],
    primaryCta: { href: '/contact/', label: 'Scope ELSxBPO coverage' },
    secondaryCta: { href: '/elsxbpo/', label: 'Open the ELSxBPO division' },
    related: ['/elsxbpo', '/bpo-kpo', '/services/kpo', '/services', '/contact'],
  },
  {
    slug: 'services-kpo',
    path: '/services/kpo',
    group: 'enterprise',
    title: 'ELSxKPO services — research, analytics, and decision support',
    description:
      'ELSxKPO services landing for market research, financial analysis, predictive analytics, and reporting. Models and dashboards are scoped per engagement. No unsourced market-size claim.',
    keywords: ['ELSxKPO services', 'knowledge process outsourcing India', 'predictive analytics', 'financial research'],
    eyebrow: 'ELSxKPO',
    headline: 'Research and analytics scoped to the decision you need to make.',
    intro:
      'This dedicated KPO landing covers research, analytics, and reporting. Forecasts and risk models are engagement deliverables. This page does not publish a model accuracy percentage.',
    maturity: 'ga',
    honesty: 'No unsourced accuracy, market-size, or revenue claim is published on this landing.',
    features: [
      { title: 'Market and financial research', body: 'Desk research and models are scoped to the question. Sources are named in the deliverable.' },
      { title: 'Predictive analytics', body: 'The predictive analytics landing describes forecasting and risk models built on your operational data.' },
      { title: 'Reporting cadence', body: 'Dashboards and packs follow the engagement calendar. A live BI fleet is not sold as a catalog SKU here.' },
      { title: 'Decision support', body: 'Recommendations stay reviewable by your team. Unsupervised trading or credit decisions are not offered.' },
    ],
    steps: [
      { name: 'Name the decision', text: 'Share the question, data access, and deadline with sales.' },
      { name: 'Scope the model or pack', text: 'Staff confirm sources, methods, and review steps.' },
      { name: 'Deliver and review', text: 'You receive the pack or model notes. Production hosting, if needed, is a separate VaultHost SKU.' },
    ],
    faqs: [
      {
        question: 'Does this page publish forecast accuracy?',
        answer: 'No. Accuracy depends on the data and the engagement. Ask for the method note with the scoped work.',
      },
      {
        question: 'Where is the predictive analytics product page?',
        answer: '/services/ai-ml/predictive-analytics is the dedicated model-work landing. This URL is the KPO services hub.',
      },
      {
        question: 'Is KPO the same as BPO?',
        answer: 'No. BPO covers operations queues. KPO covers research, analysis, and decision support.',
      },
    ],
    primaryCta: { href: '/contact/', label: 'Scope ELSxKPO work' },
    secondaryCta: { href: '/elsxkpo/', label: 'Open the ELSxKPO division' },
    related: ['/elsxkpo', '/services/ai-ml/predictive-analytics', '/bpo-kpo', '/services', '/contact'],
  },
  {
    slug: 'services-consultancy',
    path: '/services/consultancy',
    group: 'enterprise',
    title: 'ELSxConsultancy services — architecture, transformation, and operating advice',
    description:
      'ELSxConsultancy services landing for digital transformation, IT architecture, process automation, and change notes. Advice is scoped per engagement. A contact lead is not a transformation program.',
    keywords: ['ELSxConsultancy services', 'digital transformation consulting India', 'IT architecture advisory', 'process automation'],
    eyebrow: 'ELSxConsultancy',
    headline: 'Advisory that names the shipped desks, SKUs, and staff hours.',
    intro:
      'This dedicated consultancy landing is linked from /services. It covers architecture, transformation, and operating advice. Recommendations point at published VaultHost SKUs and ELSx delivery teams.',
    maturity: 'ga',
    honesty: 'A consultancy page does not provision servers, ERP tenants, or a 24/7 operations floor.',
    features: [
      { title: 'Architecture reviews', body: 'Current-state and target-state notes for software, hosting, and data. Hosting targets use plan-registry SKUs.' },
      { title: 'Transformation planning', body: 'The consulting landing under digital transformation describes the engagement shape.' },
      { title: 'Legacy notes', body: 'Legacy modernization is a separate dedicated landing. Cutover timing is scoped, not promised here.' },
      { title: 'Operating cadence', body: 'Change notes, RACI, and staff-hour retainers are agreed after scoping.' },
    ],
    steps: [
      { name: 'Share the constraint', text: 'Tell sales the system, deadline, and decision owner.' },
      { name: 'Review published options', text: 'We map the work to ELSx delivery and VaultHost SKUs that actually ship.' },
      { name: 'Start a scoped engagement', text: 'Advice or delivery begins after the statement of work. This page does not start a program by itself.' },
    ],
    faqs: [
      {
        question: 'Does consultancy include a free hosting migration?',
        answer: 'No. There is no migration catalog SKU. Buy a destination hosting SKU, then move content or scope staff hours.',
      },
      {
        question: 'Where is the transformation consulting page?',
        answer: '/services/digital-transformation/consulting is the dedicated consulting landing. This URL is the consultancy services hub.',
      },
      {
        question: 'Can advice include ERP or CRM?',
        answer: 'Yes. Salesforce and SAP integration landings sit under /services/erp-crm. Implementation is scoped per engagement.',
      },
    ],
    primaryCta: { href: '/contact/', label: 'Scope a consultancy engagement' },
    secondaryCta: { href: '/elsxconsultancy/', label: 'Open the consultancy division' },
    related: [
      '/elsxconsultancy',
      '/services/digital-transformation/consulting',
      '/services/digital-transformation/legacy-modernization',
      '/erp-crm',
      '/contact',
    ],
  },
  {
    slug: 'services-custom-software',
    path: '/services/custom-software',
    group: 'enterprise',
    title: 'Custom software hub — web, mobile, and SaaS architecture landings',
    description:
      'Dedicated custom software hub for ELSxGlobal. Child landings cover mobile apps and SaaS architecture. Hosting for shipped products uses VaultHost plan-registry SKUs. No invented delivery SLA.',
    keywords: ['custom software development India', 'SaaS architecture', 'mobile app development', 'ELSxGlobal software hub'],
    eyebrow: 'Custom software',
    headline: 'Software landings with child pages for mobile apps and SaaS architecture.',
    intro:
      'This hub replaces the generic custom-software catch-all. It points at dedicated mobile and SaaS architecture pages and at the /software division landing.',
    maturity: 'ga',
    honesty: 'A software hub does not publish a delivery SLA, team size, or unsourced project count.',
    features: [
      { title: 'Mobile apps', body: '/services/custom-software/mobile-apps covers iOS, Android, and internal enterprise apps.' },
      { title: 'SaaS architecture', body: '/services/custom-software/saas-architecture covers multi-tenant platforms, billing, and cloud-native structure.' },
      { title: 'Division delivery', body: '/software is the ELSxTech software division landing with the broader engineering offer.' },
      { title: 'Hosting after build', body: 'Production hosting uses VaultHost checkout. Default fulfillment is staff-managed until a node adapter is assigned.' },
    ],
    steps: [
      { name: 'Open the child landing', text: 'Choose mobile apps or SaaS architecture, or start from /software.' },
      { name: 'Scope the build', text: 'Sales confirms stack, environments, and whether a VaultHost SKU is required.' },
      { name: 'Ship and host', text: 'Engineering delivers the scoped product. Hosting credentials appear after fulfillment records them.' },
    ],
    faqs: [
      {
        question: 'Where do I read the mobile app offer?',
        answer: 'Open /services/custom-software/mobile-apps. This hub only indexes the software landings.',
      },
      {
        question: 'Do you host the app on VaultHost?',
        answer: 'If the engagement includes hosting, checkout uses a plan-registry SKU in INR. Tax follows the buyer billing country.',
      },
      {
        question: 'Is /software the same URL?',
        answer: 'No. /software is the division page. /services/custom-software is the services hub for the software workstream.',
      },
    ],
    primaryCta: { href: '/contact/', label: 'Scope a software build' },
    secondaryCta: { href: '/software/', label: 'Open the software division' },
    related: ['/software', '/services/custom-software/mobile-apps', '/services/custom-software/saas-architecture', '/services/tech', '/vaulthost/pricing'],
  },
  {
    slug: 'digital-marketing',
    path: '/digital-marketing',
    group: 'enterprise',
    title: 'Digital marketing services — SEO, content, and campaign operations',
    description:
      'Dedicated digital marketing landing for ELSxGlobal. SEO, content, and campaign operations are scoped per engagement. This page does not publish unsourced ranking or ROAS claims.',
    keywords: ['digital marketing services India', 'SEO operations', 'content marketing ELSxGlobal', 'campaign operations'],
    eyebrow: 'Digital marketing',
    headline: 'Marketing operations with scoped channels. No invented ranking promise.',
    intro:
      'This dedicated landing replaces the generic digital-marketing catch-all. Work covers SEO, content, and campaign operations. Results depend on the site, offer, and spend. No ranking percentage is published here.',
    maturity: 'ga',
    honesty: 'No unsourced traffic, ranking, or ROAS claim is published on this landing.',
    features: [
      { title: 'SEO operations', body: 'Technical SEO, unique titles, canonicals, and crawlable landings. Rankings are not guaranteed.' },
      { title: 'Content production', body: 'Pages, manuals, and campaign copy follow the claims registry. Retired numbers stay retired.' },
      { title: 'Campaign operations', body: 'Channel setup and reporting cadence are scoped. Ad spend is not a VaultHost catalog SKU.' },
      { title: 'Site and hosting', body: 'If the site needs hosting, VaultHost plan-registry SKUs are the checkout path.' },
    ],
    steps: [
      { name: 'Share the offer and site', text: 'Tell sales the audience, current URLs, and channels you already run.' },
      { name: 'Scope the work', text: 'Staff confirm SEO, content, or campaign operations and the reporting cadence.' },
      { name: 'Publish and measure', text: 'Shipped pages stay crawlable. Measurement uses the agreed reports. This page does not invent a lift number.' },
    ],
    faqs: [
      {
        question: 'Do you guarantee first-page rankings?',
        answer: 'No. SEO work improves crawlability and content. Rankings depend on search engines and competition.',
      },
      {
        question: 'Can marketing work include a new website?',
        answer: 'Yes. Website development is a separate landing. Hosting, if needed, checks out from VaultHost plans.',
      },
      {
        question: 'Where do contact details come from?',
        answer: 'Public phone, email, and WhatsApp come from the contact registry. This page does not invent a local campaign office.',
      },
    ],
    primaryCta: { href: '/contact/', label: 'Scope digital marketing' },
    secondaryCta: { href: '/website-development/', label: 'Website development' },
    related: ['/website-development', '/services', '/software', '/contact', '/vaulthost/website-builder'],
  },
  {
    slug: 'bpo-kpo',
    path: '/bpo-kpo',
    group: 'enterprise',
    title: 'BPO and KPO hub — operations desks and research landings',
    description:
      'Dedicated BPO and KPO hub linking ELSxBPO operations and ELSxKPO research landings. Coverage hours and research methods are scoped per engagement. No published floor size.',
    keywords: ['BPO KPO services India', 'ELSxBPO', 'ELSxKPO', 'operations and analytics outsourcing'],
    eyebrow: 'BPO and KPO',
    headline: 'One hub for operations queues and knowledge work.',
    intro:
      'This dedicated hub replaces the generic bpo-kpo catch-all. It links the BPO and KPO service landings and the division pages. Hours and methods stay engagement terms.',
    maturity: 'ga',
    honesty: 'This hub does not publish seat counts, 24/7 coverage, or unsourced accuracy claims.',
    features: [
      { title: 'BPO services', body: '/services/bpo covers support, helpdesk, and back-office operations.' },
      { title: 'KPO services', body: '/services/kpo covers research, analytics, and decision support.' },
      { title: 'Division hubs', body: '/elsxbpo and /elsxkpo remain the division landings with the broader offer.' },
      { title: 'Scoped start', body: 'Work starts after sales confirms hours, data access, and reporting. This hub does not auto-provision a desk.' },
    ],
    steps: [
      { name: 'Choose operations or research', text: 'Open the BPO landing for queues, or the KPO landing for analysis.' },
      { name: 'Scope hours and data', text: 'Sales confirms coverage, tools, and source access.' },
      { name: 'Start the engagement', text: 'Delivery follows the statement of work. Portal hosting tickets stay on VaultHost if you also buy hosting.' },
    ],
    faqs: [
      {
        question: 'Should I open /bpo-kpo or /services/bpo?',
        answer: 'Use /bpo-kpo to choose between operations and research. Use /services/bpo or /services/kpo for the dedicated service landing.',
      },
      {
        question: 'Are BPO hours 24/7 by default?',
        answer: 'No. Hours are scoped per engagement.',
      },
      {
        question: 'Can KPO work sit next to VaultHost analytics?',
        answer: 'VaultAnalytics stores first-party event counts for a site. KPO research is a separate scoped engagement.',
      },
    ],
    primaryCta: { href: '/contact/', label: 'Scope BPO or KPO' },
    secondaryCta: { href: '/services/', label: 'All services' },
    related: ['/services/bpo', '/services/kpo', '/elsxbpo', '/elsxkpo', '/services'],
  },
]

const BY_PATH = new Map(MARKETING_SERVICE_LANDINGS.map((item) => [item.path, item]))

export function getMarketingLanding(path: string): ServiceLanding | undefined {
  const normalized = path.replace(/\/+$/, '') || '/'
  return BY_PATH.get(normalized)
}

export function listMarketingLandings(): ServiceLanding[] {
  return [...MARKETING_SERVICE_LANDINGS]
}
