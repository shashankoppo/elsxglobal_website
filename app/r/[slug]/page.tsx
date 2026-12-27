import type { Metadata } from 'next';
import { ResellerStorefrontDesk } from '@/components/reseller/ResellerStorefrontDesk';
import { lookupPublicStorefrontBySlug } from '@/lib/modules/reseller/storefront';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const lookup = await lookupPublicStorefrontBySlug(params.slug);
  const name = lookup.storefront?.company_name;
  return {
    title: name ? `${name}` : 'Hosting',
    description: name
      ? `${name} managed hosting catalog. INR list prices. Checkout stays on VaultHost.`
      : 'Public hosting catalog. Checkout stays on VaultHost.',
    robots: { index: lookup.gate === 'ready', follow: true },
  };
}

export default async function ResellerStorefrontPage({ params }: { params: { slug: string } }) {
  const lookup = await lookupPublicStorefrontBySlug(params.slug);
  return <ResellerStorefrontDesk lookup={lookup} />;
}
