import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'

export const metadata = catalogMetadata('/vaulthost/waf')

export default function WafLandingPage() {
  return <CatalogPage path="/vaulthost/waf" />
}
