import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'

export const metadata = catalogMetadata('/vaulthost/reseller')

export default function ResellerLandingPage() {
  return <CatalogPage path="/vaulthost/reseller" />
}
