import { CatalogDesk } from '@/components/portal/CatalogDesk';

export default function CatalogDeskPage({ params }: { params: { id: string } }) {
  return <CatalogDesk id={params.id} />;
}
