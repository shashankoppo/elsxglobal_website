import Link from 'next/link';
import { CONTACT } from '@/lib/contact';
import { formatInrFromPaise } from '@/lib/modules/reseller/tax-presentation';
import type { PublicStorefrontLookup, PublicStorefrontPlan } from '@/lib/modules/reseller/storefront-types';
import { defaultResellerSiteConfig } from '@/lib/modules/reseller/site';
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
        ? 'This slug belongs to a reseller office that is not active, or the public site is unpublished.'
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
  const site =
    data.site ||
    defaultResellerSiteConfig({
      companyName: data.company_name,
      tagline: data.brand_tagline,
    });
  const studio = site.template === 'studio';
  const minimal = site.template === 'minimal';
  const hideBrand = Boolean(data.hide_platform_brand);

  return (
    <div className={`min-h-screen bg-background text-foreground ${minimal ? 'tracking-tight' : ''}`}>
      <ResellerStorefrontCookie slug={data.slug} />
      <header className="border-b border-border">
        <div className={`mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-3 ${studio ? 'max-w-6xl' : 'max-w-5xl'}`}>
          <div className="flex items-center gap-3">
            {data.brand_logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.brand_logo_url} alt="" className="h-9 w-9 rounded object-contain" />
            ) : (
              <div className="h-9 w-9 rounded" style={{ background: accent }} />
            )}
            <div>
              <p className="text-sm font-semibold leading-tight">{data.company_name}</p>
              <p className="text-xs text-muted-foreground">{data.brand_tagline || 'Hosting catalog'}</p>
            </div>
          </div>
          <nav className="flex flex-wrap items-center gap-4 text-sm">
            {site.nav.map((item) => (
              <a key={`${item.label}-${item.href}`} href={item.href} className="text-muted-foreground hover:text-foreground">
                {item.label}
              </a>
            ))}
            <Link href="/portal/login/" className="text-muted-foreground hover:text-foreground">
              Sign in
            </Link>
            <Link href={signup} className="rounded px-3 py-1.5 text-sm font-semibold text-black" style={{ background: accent }}>
              Create account
            </Link>
          </nav>
        </div>
      </header>

      <main className={`mx-auto px-6 ${studio ? 'max-w-6xl py-16' : 'max-w-5xl py-12'} space-y-12`}>
        <section className={studio ? 'max-w-3xl space-y-4' : 'space-y-3'}>
          <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Partner site</p>
          <h1 className={`${studio ? 'text-4xl md:text-5xl' : 'text-3xl'} font-semibold tracking-tight`}>
            {site.heroHeadline}
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl leading-relaxed">{site.heroBody}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href="#plans"
              className="rounded px-4 py-2 text-sm font-semibold text-black"
              style={{ background: accent }}
            >
              {site.ctaLabel}
            </a>
            <Link href={signup} className="rounded border border-border px-4 py-2 text-sm">
              Create account
            </Link>
          </div>
        </section>

        {site.featureCards.length > 0 && (
          <section className={`grid gap-3 ${studio ? 'md:grid-cols-3' : 'sm:grid-cols-3'}`}>
            {site.featureCards.map((card) => (
              <article key={card.title} className="border border-border p-4 space-y-2">
                <h2 className="text-sm font-semibold">{card.title}</h2>
                <p className="text-xs text-muted-foreground leading-relaxed">{card.body}</p>
              </article>
            ))}
          </section>
        )}

        {site.showCatalog && (
          <section id="plans" className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">Plans</h2>
              <p className="text-sm text-muted-foreground">
                Plans below use VaultHost registry list prices in INR. Checkout stays on VaultHost. Tax follows the
                buyer billing country.
              </p>
            </div>
            {lookup.gate === 'empty' || !data.catalog.length ? (
              <p className="text-sm text-muted-foreground">No list-price plans are published on this catalog right now.</p>
            ) : (
              groups.map((group) => (
                <div key={group.category} className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.category}</h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {group.plans.map((plan) => (
                      <article key={plan.id} className="border border-border p-4 space-y-2">
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{plan.maturity}</p>
                        <h4 className="font-medium">{plan.name}</h4>
                        <p className="font-mono text-sm" style={{ color: accent }}>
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
                </div>
              ))
            )}
          </section>
        )}
      </main>

      {site.showSupport && (
        <footer id="support" className="border-t border-border">
          <div className={`mx-auto px-6 py-6 text-xs text-muted-foreground space-y-1 ${studio ? 'max-w-6xl' : 'max-w-5xl'}`}>
            <p>
              Support:{' '}
              <a href={`mailto:${data.brand_support_email || CONTACT.email.support}`}>
                {data.brand_support_email || CONTACT.email.support}
              </a>
              {!hideBrand ? (
                <>
                  {' · '}
                  {CONTACT.phone.primary}
                </>
              ) : null}
            </p>
            {data.brand_website_url && (
              <p>
                <a href={data.brand_website_url} className="text-signal">
                  Partner website
                </a>
              </p>
            )}
            <p>{site.footerNote}</p>
            {!hideBrand && (
              <p>
                Fulfilled by {CONTACT.company.brand} / {CONTACT.company.platform}. Checkout and invoices stay on VaultHost.
              </p>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}
