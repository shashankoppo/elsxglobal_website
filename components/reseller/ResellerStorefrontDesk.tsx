import Link from 'next/link';
import { CONTACT } from '@/lib/contact';
import { formatInrFromPaise } from '@/lib/modules/reseller/tax-presentation';
import type { PublicStorefrontLookup, PublicStorefrontPlan } from '@/lib/modules/reseller/storefront-types';
import { ResellerStorefrontCookie } from './ResellerStorefrontCookie';

function groupCatalog(catalog: PublicStorefrontPlan[]): Array<{ category: string; plans: PublicStorefrontPlan[] }> {
  const groups = new Map<string, PublicStorefrontPlan[]>();
  for (const plan of catalog) {
    const key = plan.category || 'catalog';
    const list = groups.get(key) || [];
    list.push(plan);
    groups.set(key, list);
  }
  return Array.from(groups.entries()).map(([category, plans]) => ({ category, plans }));
}

function GatePanel({ lookup }: { lookup: PublicStorefrontLookup }) {
  const title =
    lookup.gate === 'invalid'
      ? 'Storefront address is not valid'
      : lookup.gate === 'blocked'
        ? 'This reseller office is not selling'
        : lookup.gate === 'unavailable'
          ? 'Catalog could not be loaded'
          : 'Storefront not found';
  const body =
    lookup.gate === 'invalid'
      ? 'Use a published /r/[slug] path with lowercase letters, numbers, and hyphens.'
      : lookup.gate === 'blocked'
        ? 'This slug belongs to a reseller office that is not active. The public catalog stays closed until staff restore the office.'
        : lookup.gate === 'unavailable'
          ? 'The public catalog is temporarily unavailable. Try again later or open the VaultHost catalog.'
          : 'No reseller storefront uses this slug. Buying a plan on VaultHost does not create a public office.';

  return (
    <div className="max-w-xl mx-auto p-8 space-y-3">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{body}</p>
      <div className="flex flex-wrap gap-3 text-sm">
        <Link href="/vaulthost/" className="text-signal">
          VaultHost catalog
        </Link>
        <Link href="/vaulthost/reseller/" className="text-signal">
          Reseller office
        </Link>
      </div>
    </div>
  );
}

export function ResellerStorefrontDesk({ lookup }: { lookup: PublicStorefrontLookup }) {
  if (lookup.gate !== 'ready' && lookup.gate !== 'empty') {
    return <GatePanel lookup={lookup} />;
  }

  const data = lookup.storefront;
  if (!data) return <GatePanel lookup={{ ...lookup, gate: 'unknown', storefront: null }} />;

  const accent = data.brand_primary_color || '#0ea5e9';
  const signup = `/portal/signup/?redirect=${encodeURIComponent(`/r/${data.slug}/`)}`;
  const groups = groupCatalog(data.catalog);
  const listsResellerStarter = data.catalog.some((plan) => plan.id === 'reseller-hosting-starter');

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ResellerStorefrontCookie slug={data.slug} />
      <header className="border-b border-border px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {data.brand_logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.brand_logo_url} alt="" className="h-10 w-10 rounded object-contain" />
          ) : (
            <div className="h-10 w-10 rounded" style={{ background: accent }} />
          )}
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Reseller catalog</p>
            <h1 className="text-xl font-semibold">{data.company_name}</h1>
            <p className="text-sm text-muted-foreground">{data.brand_tagline || 'List-price hosting catalog'}</p>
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
      <main className="max-w-5xl mx-auto p-6 space-y-8">
        <section className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Plans below use VaultHost registry list prices in INR. Checkout stays on VaultHost. Tax at checkout
            follows the buyer billing country. Settlement stays INR. This desk is branded inventory, not a private
            checkout host.
          </p>
          {listsResellerStarter && (
            <p className="text-sm text-muted-foreground">
              Buying reseller-hosting-starter writes a paid service row. Staff still authorize a reseller office
              before /reseller opens.
            </p>
          )}
        </section>
        {lookup.gate === 'empty' || !data.catalog.length ? (
          <p className="text-sm text-muted-foreground">No list-price plans are published on this catalog right now.</p>
        ) : (
          groups.map((group) => (
            <section key={group.category} className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{group.category}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {group.plans.map((plan) => (
                  <article key={plan.id} className="rounded-xl border border-border p-4 space-y-2">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{plan.maturity}</p>
                    <h3 className="font-medium">{plan.name}</h3>
                    <p className="font-mono" style={{ color: accent }}>
                      {formatInrFromPaise(plan.price_monthly_paise)}/mo
                    </p>
                    {plan.price_annual_paise ? (
                      <p className="text-xs text-muted-foreground">
                        {formatInrFromPaise(plan.price_annual_paise)}/mo billed yearly
                      </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground line-clamp-3">{plan.short_description}</p>
                    {plan.features.length > 0 && (
                      <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-0.5">
                        {plan.features.map((feature) => (
                          <li key={feature}>{feature}</li>
                        ))}
                      </ul>
                    )}
                    <Link href={plan.checkout_href} className="inline-block text-sm font-semibold" style={{ color: accent }}>
                      Buy on VaultHost checkout
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          ))
        )}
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
        <p>
          Fulfilled by {CONTACT.company.brand} / {CONTACT.company.platform}. Checkout and invoices stay on VaultHost.
        </p>
      </footer>
    </div>
  );
}
