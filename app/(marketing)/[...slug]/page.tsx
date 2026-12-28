import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ServiceLanding } from '@/components/seo/ServiceLanding';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildFaqJsonLd, buildHowToJsonLd, buildMetadata, buildServiceJsonLd } from '@/lib/metadata';
import { OFFICE_REGISTRY } from '@/lib/locations/registry';
import {
  industries as seoIndustries,
  locations as seoLocations,
} from '@/lib/seo';
import type { ServiceLanding as ServiceLandingModel } from '@/lib/seo/service-catalog';

interface CatchAllEntry {
  category: string;
  eyebrowTitle: string;
  displayTitle: string;
  metaTitle: string;
  description: string;
  topicLabel: string;
  keywords?: string[];
}

const VALID_SLUGS: Record<string, CatchAllEntry> = {
  // Industry slugs linked from /industries, nav config, and sitemap
  'industries/healthcare': {
    category: 'Industries',
    eyebrowTitle: 'Healthcare',
    displayTitle: 'Healthcare Solutions',
    metaTitle: 'Healthcare & Life Sciences Technology Solutions',
    description: seoIndustries.healthcare.description,
    topicLabel: 'healthcare',
    keywords: seoIndustries.healthcare.keywords,
  },
  'industries/finance': {
    category: 'Industries',
    eyebrowTitle: 'Financial Services',
    displayTitle: 'Finance Solutions',
    metaTitle: 'Financial Services & Fintech Technology Solutions',
    description: seoIndustries.finance.description,
    topicLabel: 'financial services',
    keywords: seoIndustries.finance.keywords,
  },
  'industries/financial-services': {
    category: 'Industries',
    eyebrowTitle: 'Financial Services',
    displayTitle: 'Financial Services Solutions',
    metaTitle: 'Financial Services & Fintech Technology Solutions',
    description: seoIndustries.finance.description,
    topicLabel: 'financial services',
    keywords: seoIndustries.finance.keywords,
  },
  'industries/ecommerce': {
    category: 'Industries',
    eyebrowTitle: 'Ecommerce',
    displayTitle: 'Ecommerce Solutions',
    metaTitle: 'E-Commerce & Retail Digital Transformation Solutions',
    description: seoIndustries.retail.description,
    topicLabel: 'e-commerce and retail',
    keywords: seoIndustries.retail.keywords,
  },
  'industries/retail': {
    category: 'Industries',
    eyebrowTitle: 'Retail',
    displayTitle: 'Retail Solutions',
    metaTitle: 'Retail & Omnichannel Commerce Solutions',
    description: seoIndustries.retail.description,
    topicLabel: 'retail',
    keywords: seoIndustries.retail.keywords,
  },
  'industries/logistics': {
    category: 'Industries',
    eyebrowTitle: 'Logistics',
    displayTitle: 'Logistics Solutions',
    metaTitle: 'Logistics & Supply Chain Technology Solutions',
    description: seoIndustries.logistics.description,
    topicLabel: 'logistics and supply chain',
    keywords: seoIndustries.logistics.keywords,
  },
  'industries/manufacturing': {
    category: 'Industries',
    eyebrowTitle: 'Manufacturing',
    displayTitle: 'Manufacturing Solutions',
    metaTitle: 'Manufacturing & Industry 4.0 Technology Solutions',
    description: seoIndustries.manufacturing.description,
    topicLabel: 'manufacturing',
    keywords: seoIndustries.manufacturing.keywords,
  },
  'industries/real-estate': {
    category: 'Industries',
    eyebrowTitle: 'Real Estate',
    displayTitle: 'Real Estate Solutions',
    metaTitle: 'Real Estate & PropTech Software Solutions',
    description: seoIndustries.realEstate.description,
    topicLabel: 'real estate',
    keywords: seoIndustries.realEstate.keywords,
  },
  'industries/education': {
    category: 'Industries',
    eyebrowTitle: 'Education',
    displayTitle: 'Education Solutions',
    metaTitle: 'Education & EdTech Digital Solutions',
    description: seoIndustries.education.description,
    topicLabel: 'education',
    keywords: seoIndustries.education.keywords,
  },
  'industries/startups': {
    category: 'Industries',
    eyebrowTitle: 'Startups',
    displayTitle: 'Startups & Scale-ups Solutions',
    metaTitle: 'Technology & Operations Solutions for Startups & Scale-ups',
    description:
      'Agile engineering teams, cloud infrastructure, scalable customer success BPO, and fractional technology leadership built for high-growth startups.',
    topicLabel: 'startups and scale-ups',
    keywords: ['startup software development', 'MVP engineering', 'startup BPO support', 'scale-up cloud'],
  },

  // Location slugs linked from nav config and sitemap
  'locations/delhi': {
    category: 'Locations',
    eyebrowTitle: 'Delhi',
    displayTitle: 'ELSxGlobal Delhi NCR',
    metaTitle: 'Enterprise IT, AI & BPO Services in Delhi NCR',
    description: seoLocations.delhi.description,
    topicLabel: 'Delhi NCR',
    keywords: seoLocations.delhi.keywords,
  },
  'locations/noida': {
    category: 'Locations',
    eyebrowTitle: 'Noida',
    displayTitle: 'ELSxGlobal Noida',
    metaTitle: 'ELSxGlobal service coverage for Noida',
    description:
      'Noida is a service-coverage note. ELSxGlobal does not publish an office, street address, or local phone for this city.',
    topicLabel: 'Noida',
    keywords: ['ELSxGlobal Noida', 'service coverage'],
  },
  'locations/chennai': {
    category: 'Locations',
    eyebrowTitle: 'Chennai',
    displayTitle: 'ELSxGlobal Chennai',
    metaTitle: 'Enterprise Technology & ERP Services in Chennai',
    description: seoLocations.chennai.description,
    topicLabel: 'Chennai',
    keywords: seoLocations.chennai.keywords,
  },
  'locations/hyderabad': {
    category: 'Locations',
    eyebrowTitle: 'Hyderabad',
    displayTitle: 'ELSxGlobal Hyderabad',
    metaTitle: 'Enterprise Software & AI Solutions in Hyderabad',
    description: seoLocations.hyderabad.description,
    topicLabel: 'Hyderabad',
    keywords: seoLocations.hyderabad.keywords,
  },
  'locations/ahmedabad': {
    category: 'Locations',
    eyebrowTitle: 'Ahmedabad',
    displayTitle: 'ELSxGlobal Ahmedabad',
    metaTitle: 'Enterprise Software & IT Solutions in Ahmedabad',
    description: seoLocations.ahmedabad.description,
    topicLabel: 'Ahmedabad',
    keywords: seoLocations.ahmedabad.keywords,
  },
  'locations/kolkata': {
    category: 'Locations',
    eyebrowTitle: 'Kolkata',
    displayTitle: 'ELSxGlobal Kolkata',
    metaTitle: 'Enterprise Technology & ERP Solutions in Kolkata',
    description: seoLocations.kolkata.description,
    topicLabel: 'Kolkata',
    keywords: seoLocations.kolkata.keywords,
  },
  'locations/singapore': {
    category: 'Locations',
    eyebrowTitle: 'Singapore',
    displayTitle: 'ELSxGlobal Singapore',
    metaTitle: 'Enterprise Cloud, Fintech & AI Consulting in Singapore',
    description: seoLocations.singapore.description,
    topicLabel: 'Singapore',
    keywords: seoLocations.singapore.keywords,
  },
  'locations/london': {
    category: 'Locations',
    eyebrowTitle: 'London',
    displayTitle: 'ELSxGlobal London',
    metaTitle: 'Enterprise Software, Fintech & Compliance Solutions in London',
    description: seoLocations.london.description,
    topicLabel: 'London',
    keywords: seoLocations.london.keywords,
  },
  'locations/new-york': {
    category: 'Locations',
    eyebrowTitle: 'New York',
    displayTitle: 'ELSxGlobal New York',
    metaTitle: 'Enterprise Software, AI & Fintech Solutions in New York',
    description: seoLocations.newyork.description,
    topicLabel: 'New York',
    keywords: seoLocations.newyork.keywords,
  },
  'locations/sydney': {
    category: 'Locations',
    eyebrowTitle: 'Sydney',
    displayTitle: 'ELSxGlobal Sydney',
    metaTitle: 'Enterprise Cloud & Digital Transformation in Sydney',
    description: seoLocations.sydney.description,
    topicLabel: 'Sydney',
    keywords: seoLocations.sydney.keywords,
  },
  'locations/toronto': {
    category: 'Locations',
    eyebrowTitle: 'Toronto',
    displayTitle: 'ELSxGlobal Toronto',
    metaTitle: 'Enterprise AI, Software & Fintech Solutions in Toronto',
    description: seoLocations.toronto.description,
    topicLabel: 'Toronto',
    keywords: seoLocations.toronto.keywords,
  },
};

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(VALID_SLUGS).map((key) => ({
    slug: key.split('/'),
  }));
}

function resolveSlugEntry(slug: string[] | undefined) {
  const key = (slug || []).filter(Boolean).join('/');
  return { key, entry: VALID_SLUGS[key] };
}

export function generateMetadata({ params }: { params: { slug: string[] } }): Metadata {
  const { key, entry } = resolveSlugEntry(params.slug);
  if (!entry) {
    notFound();
  }

  const locationId = key.startsWith('locations/') ? key.slice('locations/'.length) : '';
  const unpublishedLocation = Boolean(locationId) && !OFFICE_REGISTRY[locationId];

  const coverage = `${entry.eyebrowTitle} is a service-coverage note. ELSxGlobal does not publish an office, street address, or local phone for this city. Contact support in India for delivery.`;

  return buildMetadata({
    title: unpublishedLocation ? `Service coverage for ${entry.eyebrowTitle}` : entry.metaTitle,
    description: unpublishedLocation ? coverage : entry.description,
    path: `/${key}`,
    keywords: unpublishedLocation ? [`ELSxGlobal ${entry.eyebrowTitle}`, 'service coverage'] : entry.keywords,
    noIndex: unpublishedLocation,
  });
}

function landingFromCatchAll(key: string, entry: CatchAllEntry, unpublishedLocation: boolean): ServiceLandingModel {
  const path = `/${key}`;
  const description = unpublishedLocation
    ? `${entry.eyebrowTitle} is a service-coverage note. ELSxGlobal does not publish an office, street address, or local phone for this city. Contact support in India for delivery.`
    : entry.description;
  return {
    slug: key.replace(/\//g, '-'),
    path,
    group: 'enterprise',
    title: unpublishedLocation ? `Service coverage for ${entry.eyebrowTitle}` : entry.metaTitle,
    description,
    keywords: unpublishedLocation ? [`ELSxGlobal ${entry.eyebrowTitle}`, 'service coverage'] : entry.keywords ?? [entry.topicLabel],
    eyebrow: `${entry.category} · ${entry.eyebrowTitle}`,
    headline: unpublishedLocation ? `Service coverage for ${entry.eyebrowTitle}` : entry.displayTitle,
    intro: description,
    maturity: 'ga',
    honesty: unpublishedLocation
      ? `${entry.eyebrowTitle} is a coverage note. Published offices stay in the location registry.`
      : `This ${entry.topicLabel} landing is scoped per engagement. A contact lead is not a provisioned server or a staffed floor.`,
    features: [
      { title: `${entry.eyebrowTitle} scope`, body: description },
      { title: 'ELSxTech delivery', body: 'Custom software, AI, cloud desks, and security tickets. No 24/7 SOC SKU.' },
      { title: 'ELSxBPO and ELSxKPO', body: 'Operations queues and research work. Hours and methods are scoped per engagement.' },
      { title: 'Consultancy', body: 'Architecture and transformation advice. Hosting, if needed, checks out from VaultHost SKUs.' },
    ],
    steps: [
      { name: 'Read this landing', text: `Confirm the ${entry.topicLabel} scope on ${path}.` },
      { name: 'Talk to sales', text: 'Share the outcome you need. Staff confirm hours, data access, and whether a VaultHost SKU is required.' },
      { name: 'Start the scoped work', text: 'Delivery begins after the engagement is agreed. This page does not auto-provision a desk.' },
    ],
    faqs: [
      {
        question: `What does the ${entry.eyebrowTitle} page cover?`,
        answer: description,
      },
      {
        question: 'Does this page invent a local office?',
        answer: unpublishedLocation
          ? 'No. This city is a service-coverage note. Contact support in India for delivery.'
          : 'Published offices stay in the location registry. This landing does not invent a street address or local phone.',
      },
      {
        question: 'Where do I start?',
        answer: 'Open /contact and describe the work. If hosting is required, checkout a VaultHost plan-registry SKU in INR.',
      },
    ],
    primaryCta: { href: '/contact/', label: 'Talk to sales' },
    secondaryCta: { href: key.startsWith('locations/') ? '/locations/' : '/industries/', label: key.startsWith('locations/') ? 'Published locations' : 'Industry landings' },
    related: ['/services', '/elsxtech', '/elsxbpo', '/elsxkpo', '/elsxconsultancy', '/contact'],
    noIndex: unpublishedLocation,
  };
}

export default function GenericCatchAllPage({ params }: { params: { slug: string[] } }) {
  const { key, entry } = resolveSlugEntry(params.slug);
  if (!entry) {
    notFound();
  }
  const locationId = key.startsWith('locations/') ? key.slice('locations/'.length) : '';
  const unpublishedLocation = Boolean(locationId) && !OFFICE_REGISTRY[locationId];
  const landing = landingFromCatchAll(key, entry, unpublishedLocation);

  return (
    <>
      <JsonLd
        data={[
          buildServiceJsonLd({
            name: landing.title,
            description: landing.description,
            path: landing.path,
            category: entry.category,
          }),
          buildFaqJsonLd(landing.faqs),
          buildHowToJsonLd({
            name: landing.title,
            description: landing.intro,
            steps: landing.steps,
          }),
        ]}
      />
      <ServiceLanding service={landing} />
    </>
  );
}
