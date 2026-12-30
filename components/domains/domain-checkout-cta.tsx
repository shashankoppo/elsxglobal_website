'use client';

import Link from 'next/link';
import { useRegistrarLive } from '@/components/domains/use-domain-pricing';
import { domainCheckoutHref } from '@/lib/domains/catalog';

export function DomainCheckoutCta({ planId }: { planId: string }) {
  const registrar = useRegistrarLive();
  if (!registrar.live) {
    return (
      <p className="mt-5 text-sm text-text-secondary-v4">
        {registrar.message || 'Registration is paused until the registrar connector is live.'}
      </p>
    );
  }
  return (
    <Link href={domainCheckoutHref(planId)} className="mt-5 inline-flex v4-btn-secondary px-4 py-2 text-sm">
      Go to checkout
    </Link>
  );
}
