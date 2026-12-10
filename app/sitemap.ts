import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/metadata'
import { allIndexableRoutes } from '@/lib/seo/routes'

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  return allIndexableRoutes().map((route) => ({
    url: route.path === '/' ? SITE_URL : `${SITE_URL}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }))
}
