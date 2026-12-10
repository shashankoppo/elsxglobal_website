import type { Metadata } from 'next'
import { CONTACT } from '@/lib/contact'
import {
  buildHashtagSet,
  hashtagsAsKeywords,
  type TopicHashtagKey,
} from '@/lib/seo/hashtags'

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.elsxglobal.com').replace(
  /\/+$/,
  ''
)
export const SITE_NAME = 'ELSxGlobal'
export const DEFAULT_OG_IMAGE = '/og-image.jpg'

export interface BuildMetadataOptions {
  title: string
  description: string
  path: string
  ogImage?: string
  noIndex?: boolean
  keywords?: string[]
  /** Topic clusters → brand + topic hashtags */
  hashtagTopics?: TopicHashtagKey[]
  /** Append hashtags to OG/Twitter description */
  includeHashtagsInSocial?: boolean
  type?: 'website' | 'article'
  publishedAt?: string
  modifiedAt?: string
  authors?: string[]
}

function absoluteUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return normalized === '/' ? SITE_URL : `${SITE_URL}${normalized}`
}

/**
 * Deep metadata builder — canonical, OG, Twitter, robots, icons hints, hashtags.
 */
export function buildMetadata(opts: BuildMetadataOptions): Metadata {
  const url = absoluteUrl(opts.path)
  const fullTitle = opts.title.includes(SITE_NAME) ? opts.title : `${opts.title} | ${SITE_NAME}`
  const image = opts.ogImage || DEFAULT_OG_IMAGE
  const imageAbs = image.startsWith('http') ? image : `${SITE_URL}${image}`
  const tags = buildHashtagSet(opts.hashtagTopics || [])
  const keywordList = [
    ...(opts.keywords || []),
    ...hashtagsAsKeywords(opts.hashtagTopics || []),
  ]
  const socialDescription =
    opts.includeHashtagsInSocial && tags.length
      ? `${opts.description} ${tags.slice(0, 8).join(' ')}`
      : opts.description

  return {
    title: { absolute: fullTitle },
    description: opts.description,
    ...(keywordList.length ? { keywords: Array.from(new Set(keywordList)) } : {}),
    applicationName: SITE_NAME,
    authors: (opts.authors || [SITE_NAME]).map((name) => ({ name, url: SITE_URL })),
    creator: SITE_NAME,
    publisher: CONTACT.company.legal,
    category: 'technology',
    referrer: 'origin-when-cross-origin',
    formatDetection: { email: false, address: false, telephone: false },
    metadataBase: new URL(SITE_URL),
    alternates: {
      canonical: url,
      languages: {
        'en-IN': url,
        'en': url,
      },
    },
    robots: opts.noIndex
      ? { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
    openGraph: {
      title: fullTitle,
      description: socialDescription,
      url,
      siteName: SITE_NAME,
      locale: 'en_IN',
      type: opts.type || 'website',
      images: [
        {
          url: imageAbs,
          width: 1200,
          height: 630,
          alt: fullTitle,
          type: 'image/jpeg',
        },
      ],
      ...(opts.publishedAt
        ? { publishedTime: opts.publishedAt, modifiedTime: opts.modifiedAt || opts.publishedAt }
        : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description: socialDescription,
      images: [imageAbs],
      creator: '@elsxglobal',
      site: '@elsxglobal',
    },
    icons: {
      icon: [
        { url: '/favicon.svg', type: 'image/svg+xml' },
        { url: '/og-image.jpg', type: 'image/jpeg', sizes: '1200x630' },
      ],
      apple: [{ url: '/apple-touch-icon.svg', type: 'image/svg+xml' }],
      shortcut: ['/favicon.svg'],
    },
    appleWebApp: {
      capable: true,
      title: SITE_NAME,
      statusBarStyle: 'black-translucent',
    },
    other: {
      'theme-color': '#0a0f1a',
      'color-scheme': 'dark light',
      'geo.region': 'IN',
      'geo.placename': 'India',
      'og:phone_number': CONTACT.phone.primary,
      'og:email': CONTACT.email.general,
      'twitter:label1': 'Support',
      'twitter:data1': CONTACT.phone.primary,
      'twitter:label2': 'Email',
      'twitter:data2': CONTACT.email.general,
      ...(tags.length ? { 'article:tag': tags.join(',') } : {}),
    },
  }
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  }
}

export function buildFaqJsonLd(
  faq: Array<{ question: string; answer: string }>
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((q) => ({
      '@type': 'Question',
      name: q.question,
      acceptedAnswer: { '@type': 'Answer', text: q.answer },
    })),
  }
}

export function buildServiceJsonLd(input: {
  name: string
  description: string
  path: string
  category?: string
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.path),
    provider: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE_URL,
      parentOrganization: {
        '@type': 'Organization',
        name: CONTACT.company.legal,
        url: CONTACT.website.parent,
      },
    },
    areaServed: 'Worldwide',
    ...(input.category ? { category: input.category } : {}),
  }
}
