import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'

export const metadata = catalogMetadata('/vaulthost/cdn')

export default function CdnLandingPage() {
  return <CatalogPage path="/vaulthost/cdn" />
}
