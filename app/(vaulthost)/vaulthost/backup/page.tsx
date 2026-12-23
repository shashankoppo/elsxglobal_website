import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'

export const metadata = catalogMetadata('/vaulthost/backup')

export default function BackupLandingPage() {
  return <CatalogPage path="/vaulthost/backup" />
}
