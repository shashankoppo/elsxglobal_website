import type { Metadata } from 'next'
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildHowToJsonLd,
  buildMetadata,
  buildServiceJsonLd,
} from '@/lib/metadata'
import { JsonLd } from '@/components/seo/JsonLd'
import { getServiceLanding, type ServiceLanding } from '@/lib/seo/service-catalog'

export function metadataForService(service: ServiceLanding, noIndex = false): Metadata {
  return buildMetadata({
    title: service.title,
    description: service.description,
    path: service.path,
    keywords: service.keywords,
    noIndex,
  })
}

export function metadataForServicePath(path: string): Metadata {
  const service = getServiceLanding(path)
  if (!service) {
    return buildMetadata({
      title: 'VaultHost',
      description: 'VaultHost by ELSxGlobal',
      path,
    })
  }
  return metadataForService(service, Boolean(service.noIndex))
}

export function ServiceSeo({ path }: { path: string }) {
  const service = getServiceLanding(path)
  if (!service) return null
  const crumbs = path.startsWith('/vaulthost')
    ? [
        { name: 'Home', path: '/' },
        { name: 'VaultHost', path: '/vaulthost' },
        { name: service.title, path: service.path },
      ]
    : path.startsWith('/services')
      ? [
          { name: 'Home', path: '/' },
          { name: 'Services', path: '/services' },
          { name: service.title, path: service.path },
        ]
      : path === '/docs'
        ? [
            { name: 'Home', path: '/' },
            { name: service.title, path: service.path },
          ]
      : path.startsWith('/docs')
        ? [
            { name: 'Home', path: '/' },
            { name: 'Docs', path: '/docs' },
            { name: service.title, path: service.path },
          ]
        : [
            { name: 'Home', path: '/' },
            { name: service.title, path: service.path },
          ]
  const data: Record<string, unknown>[] = [
    buildBreadcrumbJsonLd(crumbs),
    buildServiceJsonLd({
      name: service.title,
      description: service.description,
      path: service.path,
      category: service.group,
    }),
  ]
  if (service.faqs.length) data.push(buildFaqJsonLd(service.faqs))
  if (service.steps.length) {
    data.push(
      buildHowToJsonLd({
        name: service.title,
        description: service.intro,
        steps: service.steps,
      })
    )
  }
  return <JsonLd data={data} />
}
