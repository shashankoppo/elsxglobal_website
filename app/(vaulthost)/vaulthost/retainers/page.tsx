import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'

export const metadata = catalogMetadata('/vaulthost/retainers')

export default function RetainersLandingPage() {
  return <CatalogPage path="/vaulthost/retainers" />
}
