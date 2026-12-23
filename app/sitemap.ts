import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/metadata'
import { allIndexableRoutes } from '@/lib/seo/routes'
import { listServiceSeoRoutes } from '@/lib/seo/service-catalog'

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  const map = new Map<string, { path: string; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency']; priority: number }>()
  for (const route of allIndexableRoutes()) map.set(route.path, route)
  for (const route of listServiceSeoRoutes()) {
    if (!map.has(route.path)) map.set(route.path, route)
  }
  return Array.from(map.values()).map((route) => ({
    url: route.path === '/' ? SITE_URL : `${SITE_URL}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }))
}
