import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/metadata'

/**
 * Advanced robots — protect private planes; allow major search + AI discovery crawlers
 * to public marketing only.
 */
export default function robots(): MetadataRoute.Robots {
  const disallowPrivate = [
    '/admin/',
    '/portal/',
    '/api/',
    '/auth/',
    '/login',
    '/signup',
    '/checkout/',
    '/reseller/',
    '/r/',
  ]

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: disallowPrivate,
      },
      {
        userAgent: 'GPTBot',
        allow: ['/', '/llms.txt', '/vaulthost/', '/about', '/contact', '/docs', '/sops', '/manuals', '/services'],
        disallow: disallowPrivate,
      },
      {
        userAgent: 'Google-Extended',
        allow: ['/', '/llms.txt', '/vaulthost/', '/docs', '/sops', '/manuals', '/services'],
        disallow: disallowPrivate,
      },
      {
        userAgent: 'ClaudeBot',
        allow: ['/', '/llms.txt', '/vaulthost/', '/docs', '/sops', '/manuals', '/services'],
        disallow: disallowPrivate,
      },
      {
        userAgent: 'PerplexityBot',
        allow: ['/', '/llms.txt', '/sops', '/manuals', '/docs', '/services', '/vaulthost/'],
        disallow: disallowPrivate,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
