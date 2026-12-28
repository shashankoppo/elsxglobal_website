import type { Metadata } from 'next'
import { CONTACT } from '@/lib/contact'
import {
  buildHashtagSet,
  hashtagsAsKeywords,
  type TopicHashtagKey,
} from '@/lib/seo/hashtags'

/** Public site origin — always www in production. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.elsxglobal.com').replace(
  /\/+$/,
  ''
)
export const SITE_NAME = 'ELSxGlobal'
export const VAULTHOST_BRAND = 'VaultHost by ELSxGlobal'
export const DEFAULT_OG_IMAGE = '/og-image.jpg'

export interface BuildMetadataOptions {
  title: string
  description: string
  path: string
  ogImage?: string
  noIndex?: boolean
  /** follow when noIndex — default false when noIndex */
  noFollow?: boolean
  keywords?: string[]
  hashtagTopics?: TopicHashtagKey[]
  /** Prefer false — hashtags in OG descriptions are noise */
  includeHashtagsInSocial?: boolean
  type?: 'website' | 'article'
  publishedAt?: string
  modifiedAt?: string
  authors?: string[]
}

function absoluteUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return normalized === '/' ? SITE_URL : `${SITE_URL}${normalized.replace(/\/+$/, '') || ''}`
}

/** Strip hard-coded apex/www so every page uses SITE_URL. */
export function canonicalToPath(canonical?: string | null): string {
  if (!canonical) return '/'
  try {
    if (canonical.startsWith('/')) {
      return canonical.replace(/\/+$/, '') || '/'
    }
    const u = new URL(canonical)
    const path = u.pathname.replace(/\/+$/, '') || '/'
    return path
  } catch {
    return canonical.startsWith('/') ? canonical : `/${canonical}`
  }
}

export function normalizeOgImage(image?: string | null): string {
  if (!image) return DEFAULT_OG_IMAGE
  if (image.endsWith('.png') && image.includes('og-image')) return DEFAULT_OG_IMAGE
  return image
}

function stripBrandSuffixes(title: string): string {
  return title
    .replace(/\s*\|\s*VaultHost by ELSxGlobal\s*$/i, '')
    .replace(/\s*\|\s*VaultHost\s*$/i, '')
    .replace(/\s*\|\s*ELSxGlobal\s*$/i, '')
    .replace(/\s*[—–-]\s*VaultHost by ELSxGlobal\s*$/i, '')
    .trim()
}

export function finalizePageTitle(title: string, path: string): string {
  const cleaned = stripBrandSuffixes(title)
  const suffix = path === '/vaulthost' || path.startsWith('/vaulthost/')
    ? VAULTHOST_BRAND
    : SITE_NAME
  return `${cleaned} | ${suffix}`
}

/**
 * Single metadata builder — canonical (www), OG, Twitter, robots, icons.
 * Use this (or createMetadata wrapper) everywhere; do not hand-roll Metadata.
 */
export function buildMetadata(opts: BuildMetadataOptions): Metadata {
  const path = canonicalToPath(opts.path)
  const url = absoluteUrl(path)
  const fullTitle = finalizePageTitle(opts.title, path)
  const image = normalizeOgImage(opts.ogImage)
  const imageAbs = image.startsWith('http') ? image : `${SITE_URL}${image.startsWith('/') ? image : `/${image}`}`
  const tags = buildHashtagSet(opts.hashtagTopics || [])
  const keywordList = Array.from(
    new Set([...(opts.keywords || []), ...hashtagsAsKeywords(opts.hashtagTopics || [])])
  ).slice(0, 24)
  const socialDescription =
    opts.includeHashtagsInSocial && tags.length
      ? `${opts.description} ${tags.slice(0, 4).join(' ')}`
      : opts.description

  const noIndex = Boolean(opts.noIndex)
  const noFollow = opts.noFollow ?? noIndex

  return {
    title: { absolute: fullTitle },
    description: opts.description,
    ...(keywordList.length ? { keywords: keywordList } : {}),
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
        en: url,
      },
    },
    robots: noIndex
      ? {
          index: false,
          follow: !noFollow ? true : false,
          nocache: true,
          googleBot: { index: false, follow: !noFollow },
        }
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
      siteName: path.startsWith('/vaulthost') ? VAULTHOST_BRAND : SITE_NAME,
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
      icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }],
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

export function buildProductJsonLd(input: {
  name: string
  description: string
  path: string
  sku: string
  pricePaise: number
  billing: 'monthly' | 'annual'
}): Record<string, unknown> {
  const price = (input.pricePaise / 100).toFixed(2)
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: input.name,
    description: input.description,
    sku: input.sku,
    url: absoluteUrl(input.path),
    brand: {
      '@type': 'Brand',
      name: VAULTHOST_BRAND,
    },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'INR',
      price,
      url: absoluteUrl(input.path),
      availability: 'https://schema.org/InStock',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        priceCurrency: 'INR',
        price,
        unitText: input.billing === 'annual' ? 'YEAR' : 'MONTH',
      },
    },
  }
}

export function buildHowToJsonLd(input: {
  name: string
  description: string
  steps: Array<{ name: string; text: string }>
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: input.name,
    description: input.description,
    step: input.steps.map((step, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      name: step.name,
      text: step.text,
    })),
  }
}

export function buildItemListJsonLd(input: {
  name: string
  path: string
  items: Array<{ name: string; path: string }>
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: input.name,
    url: absoluteUrl(input.path),
    numberOfItems: input.items.length,
    itemListElement: input.items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: absoluteUrl(item.path),
    })),
  }
}

export function buildWebsiteJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    publisher: {
      '@type': 'Organization',
      name: CONTACT.company.brand,
      url: SITE_URL,
    },
    inLanguage: 'en-IN',
  }
}

export function buildVaultHostSoftwareJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'VaultHost',
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web',
    url: absoluteUrl('/vaulthost'),
    offers: {
      '@type': 'Offer',
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      url: absoluteUrl('/vaulthost/pricing'),
    },
    provider: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE_URL,
    },
  }
}
