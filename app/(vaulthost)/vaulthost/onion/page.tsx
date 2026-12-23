import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'

export const metadata = catalogMetadata('/vaulthost/onion')

export default function OnionLandingPage() {
  return <CatalogPage path="/vaulthost/onion" />
}
