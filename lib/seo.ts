import { Metadata } from 'next';
import { CONTACT } from '@/lib/contact';
import {
  SITE_URL,
  buildMetadata,
  canonicalToPath,
  normalizeOgImage,
} from '@/lib/metadata';

/** @deprecated Prefer SITE_URL from @/lib/metadata — kept as alias for schema helpers */
const BASE_URL = SITE_URL;
const PARENT_URL = CONTACT.website.parent || 'https://evolucentsphere.com';

export const parentOrganization = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'EvolucentSphere Pvt. Ltd.',
  alternateName: 'EvolucentSphere',
  url: PARENT_URL,
  logo: `${SITE_URL}/logo.svg`,
  description: 'India-based technology group delivering AI-driven BPO, KPO, IT services, and consultancy solutions globally. Founded in 2020, headquartered in Jabalpur, Madhya Pradesh.',
  foundingDate: '2020',
  founder: [
    { '@type': 'Person', name: 'Harsh Raj Patel', jobTitle: 'Co-Founder & CEO' },
    { '@type': 'Person', name: 'Shashank Patel', jobTitle: 'Co-Founder & CTO' },
  ],
  contactPoint: {
    '@type': 'ContactPoint',
    telephone: CONTACT.phone.primary,
    contactType: 'customer service',
    email: CONTACT.email.general,
    areaServed: 'Worldwide',
    availableLanguage: ['English', 'Hindi'],
  },
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Jabalpur, Madhya Pradesh',
    addressLocality: 'Jabalpur',
    addressRegion: 'Madhya Pradesh',
    addressCountry: 'IN',
  },
  sameAs: [
    'https://linkedin.com/company/elsxglobal',
    'https://twitter.com/elsxglobal',
    'https://www.instagram.com/elsxglobal',
    'https://elsxglobal.wordpress.com',
    'https://elsxtech.blogspot.com',
  ],
  areaServed: ['IN', 'US', 'GB', 'AE', 'SG', 'AU', 'CA', 'DE', 'RU'],
  industry: 'Information Technology and Services',
  numberOfEmployees: { '@type': 'QuantitativeValue', value: '201-500' },
};

export const defaultOrganization = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'ELSxGlobal',
  alternateName: 'EvolucentSphere Global',
  url: BASE_URL,
  logo: `${SITE_URL}/logo.svg`,
  description: 'ELSxGlobal by EvolucentSphere Pvt. Ltd. — enterprise transformation ecosystem spanning AI, BPO, KPO, consultancy, and VaultHost cloud. Offices across India and Dubai.',
  foundingDate: '2020-01-01',
  parentOrganization: {
    '@type': 'Organization',
    name: 'EvolucentSphere Pvt. Ltd.',
    url: PARENT_URL,
  },
  founder: [
    { '@type': 'Person', name: 'Harsh Raj Patel', jobTitle: 'Co-Founder & CEO' },
    { '@type': 'Person', name: 'Shashank Patel', jobTitle: 'Co-Founder & CTO' },
  ],
  contactPoint: [
    {
      '@type': 'ContactPoint',
      telephone: CONTACT.phone.primary,
      contactType: 'sales',
      areaServed: 'India',
      availableLanguage: ['English', 'Hindi'],
    },
    {
      '@type': 'ContactPoint',
      telephone: CONTACT.phone.secondary,
      contactType: 'technical support',
      areaServed: 'Worldwide',
      availableLanguage: ['English'],
    },
  ],
  sameAs: [
    'https://linkedin.com/company/elsxglobal',
    'https://twitter.com/elsxglobal',
    'https://facebook.com/elsxglobal',
    'https://instagram.com/elsxglobal',
    'https://elsxglobal.wordpress.com',
    PARENT_URL,
  ],
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Jabalpur, Madhya Pradesh',
    addressLocality: 'Jabalpur',
    addressRegion: 'Madhya Pradesh',
    addressCountry: 'IN',
  },
  areaServed: ['IN', 'US', 'GB', 'AE', 'SG', 'AU', 'CA'],
  industry: 'Software Development',
  numberOfEmployees: { '@type': 'QuantitativeValue', value: '201-500' },
  subOrganization: [
    {
      '@type': 'Organization',
      name: 'ELSxGlobal',
      url: BASE_URL,
      description: 'Flagship division — enterprise software, AI, cloud, and digital transformation.',
    },
    {
      '@type': 'Organization',
      name: 'ELSxSoftwareoverload',
      url: `${PARENT_URL}/elsxsoftwareoverload`,
      description: 'Custom software development, SaaS, and cloud solutions division.',
    },
    {
      '@type': 'Organization',
      name: 'ELSxTech',
      url: 'https://elsxtech.blogspot.com',
      description: 'Technology consulting and IT infrastructure services.',
    },
  ],
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Enterprise Technology Services',
    itemListElement: [
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Custom Software Development', url: `${BASE_URL}/software/` } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Website Development', url: `${BASE_URL}/website-development/` } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'AI & Machine Learning Solutions', url: `${BASE_URL}/ai-solutions/` } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Cloud hub — hosting and inventory desks', url: `${BASE_URL}/cloud/` } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'ERP & CRM Implementation', url: `${BASE_URL}/erp-crm/` } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Cybersecurity hub — WAF policy, session IAM, and incident tickets', url: `${BASE_URL}/cybersecurity/` } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Digital Marketing', url: `${BASE_URL}/digital-marketing/` } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Business Process Outsourcing', url: `${BASE_URL}/bpo-kpo/` } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Managed Hosting - VaultHost', url: `${BASE_URL}/vaulthost/` } },
    ],
  },
};

export interface SEOPageConfig {
  title?: string;
  description?: string;
  keywords?: string[];
  canonical?: string;
  ogImage?: string;
  ogTitle?: string;
  ogDescription?: string;
  type?: 'website' | 'article';
  publishedAt?: string;
  modifiedAt?: string;
  author?: string;
  breadcrumb?: Array<{ name: string; url: string }>;
  faq?: Array<{ question: string; answer: string }>;
  serviceSchema?: {
    name: string;
    description: string;
    provider?: string;
    areaServed?: string;
    category?: string;
  };
  productSchema?: {
    name: string;
    description: string;
    brand?: string;
    category?: string;
    offers: Array<{
      name: string;
      price: number;
      priceCurrency?: string;
      billingDuration?: string;
      availability?: string;
    }>;
  };
  articleSchema?: {
    headline: string;
    image: string;
    publishedAt: string;
    modifiedAt?: string;
    author: string;
    category: string;
    tags?: string[];
  };
  localBusiness?: {
    name: string;
    address: string;
    city: string;
    state: string;
    postalCode?: string;
    phone: string;
    latitude?: string;
    longitude?: string;
  };
  robots?: { index: boolean; follow: boolean };
}

/**
 * Legacy page config → delegates to buildMetadata (www canonical, jpg OG, en_IN).
 * Prefer importing buildMetadata with `path` directly for new pages.
 */
export function createMetadata(config: SEOPageConfig): Metadata {
  const path = canonicalToPath(config.canonical)
  const title = config.ogTitle || config.title || 'ELSxGlobal'
  const description =
    config.ogDescription ||
    config.description ||
    'Enterprise technology and VaultHost cloud by EvolucentSphere Pvt. Ltd.'
  const noIndex = config.robots ? config.robots.index === false : false
  const noFollow = config.robots ? config.robots.follow === false : noIndex

  const meta = buildMetadata({
    title,
    description,
    path,
    ogImage: normalizeOgImage(config.ogImage),
    keywords: config.keywords,
    type: config.type || 'website',
    publishedAt: config.publishedAt,
    modifiedAt: config.modifiedAt,
    authors: config.author ? [config.author] : undefined,
    noIndex,
    noFollow,
    includeHashtagsInSocial: false,
  })

  if (process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION) {
    return {
      ...meta,
      verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION },
    }
  }
  return meta
}

function absolutizeLegacyUrl(url: string): string {
  const path = canonicalToPath(url)
  return path === '/' ? SITE_URL : `${SITE_URL}${path}`
}

export function createSchemaMarkup(config: SEOPageConfig): string[] {
  const schemas: unknown[] = [defaultOrganization];

  // Breadcrumb
  if (config.breadcrumb) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: config.breadcrumb.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        item: absolutizeLegacyUrl(item.url),
      })),
    });
  }

  // FAQ
  if (config.faq) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: config.faq.map((q) => ({
        '@type': 'Question',
        name: q.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: q.answer,
        },
      })),
    });
  }

  // Service
  if (config.serviceSchema) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: config.serviceSchema.name,
      description: config.serviceSchema.description,
      provider: {
        '@type': 'Organization',
        name: config.serviceSchema.provider || 'ELSxGlobal',
        url: BASE_URL,
        parentOrganization: {
          '@type': 'Organization',
          name: 'EvolucentSphere',
          url: 'https://evolucentsphere.com',
        },
      },
      ...(config.serviceSchema.areaServed && {
        areaServed: {
          '@type': 'Place',
          name: config.serviceSchema.areaServed,
        },
      }),
      ...(config.serviceSchema.category && {
        category: config.serviceSchema.category,
      }),
    });
  }

  // Product (for VaultHost tiers)
  if (config.productSchema) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: config.productSchema.name,
      description: config.productSchema.description,
      brand: {
        '@type': 'Brand',
        name: config.productSchema.brand || 'VaultHost',
      },
      ...(config.productSchema.category && {
        category: config.productSchema.category,
      }),
      offers: config.productSchema.offers.map((offer) => ({
        '@type': 'Offer',
        name: offer.name,
        price: offer.price,
        priceCurrency: offer.priceCurrency || 'INR',
        availability: offer.availability || 'https://schema.org/InStock',
        url: config.canonical,
        seller: {
          '@type': 'Organization',
          name: 'ELSxGlobal',
          url: BASE_URL,
        },
      })),
      isPartOf: {
        '@type': 'Organization',
        name: 'EvolucentSphere',
        url: 'https://evolucentsphere.com',
      },
    });
  }

  // Article
  if (config.articleSchema) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: config.articleSchema.headline,
      image: [`${BASE_URL}${config.articleSchema.image}`],
      datePublished: config.articleSchema.publishedAt,
      dateModified: config.articleSchema.modifiedAt || config.articleSchema.publishedAt,
      author: {
        '@type': 'Person',
        name: config.articleSchema.author,
      },
      publisher: {
        '@type': 'Organization',
        name: 'ELSxGlobal',
        logo: {
          '@type': 'ImageObject',
          url: `${BASE_URL}/logo.svg`,
        },
      },
      articleSection: config.articleSchema.category,
      keywords: config.articleSchema.tags?.join(', '),
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': config.canonical,
      },
    });
  }

  // Local Business
  if (config.localBusiness) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: config.localBusiness.name,
      image: `${BASE_URL}/logo.svg`,
      telephone: config.localBusiness.phone,
      address: {
        '@type': 'PostalAddress',
        streetAddress: config.localBusiness.address,
        addressLocality: config.localBusiness.city,
        addressRegion: config.localBusiness.state,
        addressCountry: 'IN',
        ...(config.localBusiness.postalCode && { postalCode: config.localBusiness.postalCode }),
      },
      ...(config.localBusiness.latitude && config.localBusiness.longitude && {
        geo: {
          '@type': 'GeoCoordinates',
          latitude: config.localBusiness.latitude,
          longitude: config.localBusiness.longitude,
        },
      }),
      url: config.canonical,
      parentOrganization: {
        '@type': 'Organization',
        name: 'ELSxGlobal',
        url: BASE_URL,
      },
    });
  }

  return schemas.map((s) => JSON.stringify(s));
}

// Site-wide service definitions
export const services = {
  software: {
    name: 'Custom Software Development',
    title: 'Custom Software Development Company | ELSxGlobal',
    description: 'Enterprise-grade web apps, mobile apps, and API platforms for Indian and global businesses. Built by EvolucentSphere engineering teams.',
    keywords: ['custom software development India', 'enterprise software development Mumbai', 'web application development', 'mobile app development India', 'API development services', 'enterprise software solutions', 'software development company Bangalore'],
    path: '/software',
  },
  website: {
    name: 'Website Development',
    title: 'Website Development Company | ELSxGlobal',
    description: 'High-performance, SEO-ready websites and e-commerce platforms. Corporate sites and web apps built with Next.js and React.',
    keywords: ['website development company India', 'e-commerce development Mumbai', 'corporate website development', 'WordPress development India', 'Next.js development', 'web design company Bangalore', 'e-commerce website development'],
    path: '/website-development',
  },
  ai: {
    name: 'AI & Machine Learning Solutions',
    title: 'AI & Machine Learning Solutions | ELSxGlobal',
    description: 'Predictive analytics, NLP, computer vision, and custom AI models for enterprise intelligence — delivered from India with global reach.',
    keywords: ['AI solutions India', 'machine learning services', 'predictive analytics', 'NLP services India', 'computer vision solutions', 'AI consulting Mumbai', 'business intelligence AI'],
    path: '/ai-solutions',
  },
  cloud: {
    name: 'Cloud hub — hosting and inventory desks',
    title: 'Cloud hub — hosting, inventory desks, tickets, and retainers | ELSxGlobal',
    description:
      'ELSxGlobal Cloud and DevOps hub maps shipped VaultHost hosting SKUs, managed-database inventory, storage with a 10 MB object cap, DNS inventory, WAF and CDN policy, container namespaces, Portal Support tickets, and staff retainers. Checkout is INR plus GST. A live global fleet is not claimed.',
    keywords: [
      'VaultHost cloud hub India',
      'INR GST hosting inventory',
      'managed database inventory',
      'WAF CDN policy desks',
      'ELSxGlobal cloud devops',
    ],
    path: '/cloud',
  },
  erp: {
    name: 'ERP & CRM Implementation',
    title: 'ERP & CRM Implementation Services | ELSxGlobal',
    description: 'Odoo, Salesforce, and custom ERP/CRM implementation with process automation for Indian and global enterprises.',
    keywords: ['ERP implementation India', 'Odoo implementation Mumbai', 'CRM implementation services', 'Salesforce consulting India', 'business process automation', 'digital transformation ERP'],
    path: '/erp-crm',
  },
  cybersecurity: {
    name: 'Cybersecurity hub — WAF policy, session IAM, and incident tickets',
    title: 'Cybersecurity hub — WAF policy, session IAM, and incident tickets | ELSxGlobal',
    description:
      'ELSxGlobal cybersecurity hub maps shipped desks: WAF policy inventory, portal session MFA and org IAM, incident tickets, and retainers. There is no pentest catalog SKU and no 24/7 SOC. Checkout is INR plus GST. Adapter status stays later.',
    keywords: [
      'cybersecurity desks India',
      'WAF policy inventory',
      'incident tickets',
      'session MFA org IAM',
      'no 24/7 SOC',
    ],
    path: '/cybersecurity',
  },
  digitalMarketing: {
    name: 'Digital Marketing Services',
    title: 'Digital Marketing Agency | ELSxGlobal',
    description: 'SEO, PPC, social, content, and performance marketing for Indian businesses — measured, not hyped.',
    keywords: ['digital marketing agency India', 'SEO services Mumbai', 'PPC management India', 'social media marketing', 'content marketing services', 'performance marketing', 'search engine optimization'],
    path: '/digital-marketing',
  },
  bpo: {
    name: 'Business Process Outsourcing',
    title: 'BPO & KPO Services | ELSxGlobal',
    description: 'Data processing, customer support, research, and back-office operations for Indian and global enterprises.',
    keywords: ['BPO services India', 'KPO services Mumbai', 'business process outsourcing', 'data processing services', 'customer support outsourcing', 'back office operations India'],
    path: '/bpo-kpo',
  },
  vaulthost: {
    name: 'VaultHost - Managed Hosting',
    title: 'Managed Hosting & Cloud Infrastructure | VaultHost',
    description: 'Premium VaultHost managed hosting — VPS, dedicated, cloud, and WordPress with INR+GST billing and local engineering support.',
    keywords: ['managed hosting India', 'cloud hosting Mumbai', 'dedicated server hosting', 'VPS hosting India', 'managed WordPress hosting', 'enterprise hosting solutions', 'VaultHost cloud India'],
    path: '/vaulthost',
  },
};

// Industry definitions
export const industries = {
  manufacturing: {
    name: 'Manufacturing',
    description: 'Digital transformation solutions for manufacturing companies. Smart factory, Industry 4.0, ERP integration, and supply chain optimization.',
    keywords: ['manufacturing ERP India', 'smart factory solutions', 'Industry 4.0 India', 'manufacturing software', 'supply chain optimization', 'MRP software India'],
    path: '/industries/manufacturing',
  },
  healthcare: {
    name: 'Healthcare',
    description: 'Healthcare technology solutions for hospitals, clinics, and pharmaceutical companies. EMR, practice management, and telemedicine platforms.',
    keywords: ['healthcare software India', 'EMR software Mumbai', 'hospital management system', 'telemedicine platform India', 'pharmaceutical software', 'healthcare IT solutions'],
    path: '/industries/healthcare',
  },
  finance: {
    name: 'Financial Services',
    description: 'Fintech and banking technology solutions. Core banking, payment processing, risk management, and regulatory compliance software.',
    keywords: ['fintech software India', 'banking software solutions', 'payment processing', 'risk management software', 'financial services technology', 'regulatory compliance software'],
    path: '/industries/financial-services',
  },
  retail: {
    name: 'Retail & E-commerce',
    description: 'Retail technology solutions. Omnichannel commerce, POS systems, inventory management, and customer engagement platforms.',
    keywords: ['retail software India', 'e-commerce platform development', 'POS system India', 'inventory management software', 'omnichannel commerce', 'retail technology solutions'],
    path: '/industries/retail',
  },
  logistics: {
    name: 'Logistics & Transportation',
    description: 'Logistics and supply chain technology. Fleet management, route optimization, warehouse management, and freight tracking systems.',
    keywords: ['logistics software India', 'fleet management system', 'warehouse management software', 'route optimization', 'freight tracking', 'supply chain technology'],
    path: '/industries/logistics',
  },
  realEstate: {
    name: 'Real Estate',
    description: 'Real estate technology solutions. Property management, CRM for builders, lead management, and real estate marketing platforms.',
    keywords: ['real estate software India', 'property management system', 'real estate CRM', 'lead management real estate', 'builder software India', 'real estate marketing'],
    path: '/industries/real-estate',
  },
  education: {
    name: 'Education',
    description: 'EdTech solutions for schools, colleges, and training institutes. Learning management systems, student portals, and assessment platforms.',
    keywords: ['EdTech solutions India', 'LMS software', 'school management system', 'student portal development', 'online learning platform', 'education technology India'],
    path: '/industries/education',
  },
};

// Location definitions
export const locations = {
  mumbai: {
    name: 'Mumbai',
    state: 'Maharashtra',
    description: 'Software development and technology solutions company in Mumbai, Maharashtra. Custom software, ERP, cloud, and AI services for Mumbai enterprises.',
    keywords: ['software development company Mumbai', 'IT company Mumbai', 'software company Maharashtra', 'Mumbai tech solutions', 'Mumbai IT services', 'Mumbai software development'],
    path: '/locations/mumbai',
  },
  delhi: {
    name: 'Delhi',
    state: 'Delhi',
    description: 'Enterprise technology solutions in Delhi NCR. Custom software, ERP, cloud, and AI services for Delhi-based enterprises.',
    keywords: ['software development company Delhi', 'IT company Delhi NCR', 'software company Delhi', 'Delhi tech solutions', 'Delhi IT services', 'Noida software development'],
    path: '/locations/delhi',
  },
  bangalore: {
    name: 'Bangalore',
    state: 'Karnataka',
    description: 'AI and software development company in Bangalore, Karnataka. Machine learning, cloud, and enterprise software solutions for Bangalore tech companies.',
    keywords: ['software development company Bangalore', 'AI company Bangalore', 'IT company Bangalore', 'Bangalore tech solutions', 'Karnataka software development', 'Bangalore cloud services'],
    path: '/locations/bangalore',
  },
  chennai: {
    name: 'Chennai',
    state: 'Tamil Nadu',
    description: 'Enterprise technology solutions in Chennai, Tamil Nadu. Custom software, ERP, and cloud services for Chennai manufacturing and IT companies.',
    keywords: ['software development company Chennai', 'IT company Chennai', 'software company Tamil Nadu', 'Chennai tech solutions', 'Chennai IT services', 'Chennai ERP solutions'],
    path: '/locations/chennai',
  },
  hyderabad: {
    name: 'Hyderabad',
    state: 'Telangana',
    description: 'Software development and AI solutions company in Hyderabad, Telangana. Enterprise technology solutions for Hyderabad IT and pharmaceutical companies.',
    keywords: ['software development company Hyderabad', 'IT company Hyderabad', 'software company Telangana', 'Hyderabad tech solutions', 'Hyderabad IT services', 'Hyderabad AI solutions'],
    path: '/locations/hyderabad',
  },
  pune: {
    name: 'Pune',
    state: 'Maharashtra',
    description: 'Enterprise technology solutions in Pune, Maharashtra. Custom software, ERP, and manufacturing solutions for Pune automotive and IT companies.',
    keywords: ['software development company Pune', 'IT company Pune', 'software company Pune', 'Pune tech solutions', 'Pune IT services', 'Pune manufacturing software'],
    path: '/locations/pune',
  },
  ahmedabad: {
    name: 'Ahmedabad',
    state: 'Gujarat',
    description: 'Software development and IT solutions company in Ahmedabad, Gujarat. Enterprise technology solutions for Ahmedabad manufacturing and trading companies.',
    keywords: ['software development company Ahmedabad', 'IT company Ahmedabad', 'software company Gujarat', 'Ahmedabad tech solutions', 'Ahmedabad IT services', 'Gujarat software development'],
    path: '/locations/ahmedabad',
  },
  kolkata: {
    name: 'Kolkata',
    state: 'West Bengal',
    description: 'Enterprise technology solutions in Kolkata, West Bengal. Custom software, ERP, and IT services for Kolkata enterprises and government organizations.',
    keywords: ['software development company Kolkata', 'IT company Kolkata', 'software company West Bengal', 'Kolkata tech solutions', 'Kolkata IT services', 'Kolkata ERP solutions'],
    path: '/locations/kolkata',
  },
  dubai: {
    name: 'Dubai',
    state: 'UAE',
    description: 'Enterprise technology solutions in Dubai, UAE. Custom software, ERP, and cloud services for Dubai-based enterprises and free zone companies.',
    keywords: ['software development company Dubai', 'IT company Dubai', 'ERP solutions UAE', 'Dubai tech solutions', 'UAE IT services', 'Dubai cloud services'],
    path: '/locations/dubai',
  },
  singapore: {
    name: 'Singapore',
    state: 'Singapore',
    description: 'Enterprise technology solutions in Singapore. Custom software, fintech, and cloud solutions for Singapore financial and technology companies.',
    keywords: ['software development company Singapore', 'IT company Singapore', 'fintech solutions Singapore', 'Singapore tech solutions', 'Singapore IT services', 'Singapore cloud services'],
    path: '/locations/singapore',
  },
  london: {
    name: 'London',
    state: 'UK',
    description: 'Enterprise technology solutions in London, UK. Custom software, fintech, and compliance solutions for UK financial and technology companies.',
    keywords: ['software development company London', 'IT company London', 'fintech solutions UK', 'London tech solutions', 'UK IT services', 'London cloud services'],
    path: '/locations/london',
  },
  newyork: {
    name: 'New York',
    state: 'USA',
    description: 'Enterprise technology solutions in New York, USA. Custom software, fintech, and AI solutions for NYC enterprises and startups.',
    keywords: ['software development company New York', 'IT company NYC', 'fintech solutions USA', 'New York tech solutions', 'USA IT services', 'NYC cloud services'],
    path: '/locations/new-york',
  },
  sydney: {
    name: 'Sydney',
    state: 'Australia',
    description: 'Enterprise technology solutions in Sydney, Australia. Custom software, cloud, and digital transformation for Australian enterprises.',
    keywords: ['software development company Sydney', 'IT company Sydney', 'cloud solutions Australia', 'Sydney tech solutions', 'Australia IT services', 'Sydney digital transformation'],
    path: '/locations/sydney',
  },
  toronto: {
    name: 'Toronto',
    state: 'Canada',
    description: 'Enterprise technology solutions in Toronto, Canada. Custom software, AI, and fintech solutions for Canadian enterprises.',
    keywords: ['software development company Toronto', 'IT company Toronto', 'fintech solutions Canada', 'Toronto tech solutions', 'Canada IT services', 'Toronto AI solutions'],
    path: '/locations/toronto',
  },
};

// EvolucentSphere ecosystem divisions
export const ecosystemDivisions = [
  {
    name: 'ELSxGlobal',
    url: SITE_URL,
    description: 'Flagship division — enterprise software, AI, cloud, cybersecurity, and digital transformation.',
    role: 'Flagship Division',
  },
  {
    name: 'ELSxSoftware',
    url: `${PARENT_URL}/elsxsoftware`,
    description: 'Custom software development, SaaS platforms, and cloud-native solutions.',
    role: 'Software Division',
  },
  {
    name: 'ELSxTech',
    url: 'https://elsxtech.blogspot.com',
    description: 'Technology consulting, IT infrastructure, and managed services.',
    role: 'Technology Consulting',
  },
  {
    name: 'VaultHost',
    url: `${SITE_URL}/vaulthost`,
    description: 'Enterprise hosting, cloud infrastructure, and managed WordPress hosting.',
    role: 'Hosting Infrastructure',
  },
];

export const parentCompanyInfo = {
  name: 'EvolucentSphere Pvt. Ltd.',
  url: 'https://evolucentsphere.com',
  founded: '2020',
  headquarters: 'Jabalpur, Madhya Pradesh, India',
  employees: '201-500',
  email: CONTACT.email.general,
  phone1: CONTACT.phone.primary,
  phone2: CONTACT.phone.secondary,
  description: 'India-based technology company delivering AI-driven BPO, KPO, IT services, software development, and strategic consultancy worldwide. EvolucentSphere operates a multi-division ecosystem serving clients across India, UAE, USA, UK, Singapore, and beyond.',
  divisions: ecosystemDivisions,
};
