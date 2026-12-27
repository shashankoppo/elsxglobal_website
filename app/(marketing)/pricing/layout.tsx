import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';

const nano = getPlan('vps-nano');
const elite = getPlan('vps-elite');

export const metadata: Metadata = buildMetadata({
  title: 'Pricing — VaultHost Cloud & ELSxGlobal Services',
  description: `VaultHost VPS catalog from the plan registry: ${nano ? paiseToRupees(nano.price_monthly_paise) : 'registry'}/mo to ${elite ? paiseToRupees(elite.price_monthly_paise) : 'registry'}/mo. ${CATALOG_TAX_CARD_NOTE}. No free tier.`,
  path: '/pricing',
  keywords: [
    'VaultHost pricing',
    'cloud hosting pricing India',
    'VPS pricing India',
    'managed database pricing',
    'enterprise cloud hosting cost',
    'BPO services pricing India',
    'KPO analytics pricing',
    'software development engagement pricing',
  ],
});

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
