'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CONTACT } from '@/lib/contact';

type Storefront = {
  slug: string;
  company_name: string;
  brand_logo_url: string | null;
  brand_support_email: string | null;
  brand_primary_color: string | null;
  brand_tagline: string | null;
  brand_website_url: string | null;
  catalog: Array<{
    id: string;
    name: string;
    category: string;
    price_monthly_paise: number;
    price_annual_paise: number | null;
    short_description: string;
    maturity: string;
    checkout_href: string;
  }>;
};

export default function ResellerStorefrontPage({ params }: { params: { slug: string } }) {
  const [data, setData] = useState<Storefront | null | undefined>(undefined);
  const accent = data?.brand_primary_color || '#0ea5e9';

  useEffect(() => {
    fetch(`/api/reseller/storefront?slug=${encodeURIComponent(params.slug)}`)
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        setData(r.ok ? json.data : null);
      })
      .catch(() => setData(null));
  }, [params.slug]);

  if (data === undefined) {
    return <p className="p-8 text-sm text-muted-foreground">Loading storefront…</p>;
  }
  if (!data) {
    return (
      <div className="max-w-xl mx-auto p-8 space-y-3">
        <h1 className="text-2xl font-semibold">Storefront not found</h1>
        <p className="text-sm text-muted-foreground">This reseller storefront is inactive or the slug is unknown.</p>
        <Link href="/vaulthost/" className="text-signal text-sm">
          VaultHost catalog
        </Link>
      </div>
    );
  }

  const inr = (paise: number) => `₹${(Number(paise || 0) / 100).toLocaleString('en-IN')}`;
  const signup = `/portal/signup/?redirect=${encodeURIComponent(`/r/${data.slug}/`)}`;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {data.brand_logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.brand_logo_url} alt="" className="h-10 w-10 rounded object-contain" />
          ) : (
            <div className="h-10 w-10 rounded" style={{ background: accent }} />
          )}
          <div>
            <h1 className="text-xl font-semibold">{data.company_name}</h1>
            <p className="text-sm text-muted-foreground">{data.brand_tagline || 'Hosting catalog'}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href={signup} className="rounded px-3 py-2 font-semibold text-black" style={{ background: accent }}>
            Create account
          </Link>
          <Link href="/portal/login/" className="text-signal">
            Sign in
          </Link>
        </div>
      </header>
      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <p className="text-sm text-muted-foreground">
          Plans below use VaultHost list prices in INR. Checkout stays on this platform so GST invoices and fulfillment
          remain intact.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.catalog.map((plan) => (
            <article key={plan.id} className="rounded-xl border border-border p-4 space-y-2">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {plan.category} · {plan.maturity}
              </p>
              <h2 className="font-medium">{plan.name}</h2>
              <p className="font-mono" style={{ color: accent }}>
                {inr(plan.price_monthly_paise)}/mo
              </p>
              <p className="text-xs text-muted-foreground line-clamp-3">{plan.short_description}</p>
              <Link href={plan.checkout_href} className="inline-block text-sm font-semibold" style={{ color: accent }}>
                Buy
              </Link>
            </article>
          ))}
        </div>
      </main>
      <footer className="border-t border-border px-6 py-4 text-xs text-muted-foreground space-y-1">
        <p>
          Support:{' '}
          <a href={`mailto:${data.brand_support_email || CONTACT.email.support}`}>
            {data.brand_support_email || CONTACT.email.support}
          </a>
          {' · '}
          {CONTACT.phone.primary}
        </p>
        {data.brand_website_url && (
          <p>
            <a href={data.brand_website_url} className="text-signal">
              Partner website
            </a>
          </p>
        )}
        <p>Fulfilled by {CONTACT.company.brand} / {CONTACT.company.platform}.</p>
      </footer>
    </div>
  );
}
