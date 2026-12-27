import Link from 'next/link';
import { CONTACT } from '@/lib/contact';
import type { PublicStorefrontLookup } from '@/lib/modules/reseller/storefront-types';
import { defaultResellerSiteConfig } from '@/lib/modules/reseller/site';
import { accentInk } from '@/lib/modules/reseller/storefront-present';
import { ResellerStorefrontCookie } from './ResellerStorefrontCookie';
import { ResellerStorefrontCatalog } from './ResellerStorefrontCatalog';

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
    <div className="min-h-screen bg-[#070b12] text-slate-100">
      <div className="mx-auto max-w-xl px-6 py-24 space-y-4">
        <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Partner site</p>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm leading-relaxed text-slate-400">{body}</p>
        <div className="flex flex-wrap gap-4 text-sm">
          <Link href="/vaulthost/" className="text-sky-300 hover:text-sky-200">
            VaultHost catalog
          </Link>
          <Link href="/vaulthost/reseller/" className="text-sky-300 hover:text-sky-200">
            Reseller office
          </Link>
        </div>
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

  const accent = data.brand_primary_color || '#38bdf8';
  const ink = accentInk(accent);
  const signup = `/portal/signup/?redirect=${encodeURIComponent(`/r/${data.slug}/`)}`;
  const site =
    data.site ||
    defaultResellerSiteConfig({
      companyName: data.company_name,
      tagline: data.brand_tagline,
    });
  const hideBrand = Boolean(data.hide_platform_brand);
  const supportEmail = data.brand_support_email || CONTACT.email.support;
  const year = new Date().getFullYear();

  return (
    <div
      className={`min-h-screen bg-[#070b12] text-slate-100 ${
        site.template === 'minimal' ? 'tracking-tight' : site.template === 'studio' ? 'font-serif' : ''
      }`}
      data-template={site.template}
    >
      <ResellerStorefrontCookie slug={data.slug} />
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070b12]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <a href="#top" className="flex items-center gap-3">
            {data.brand_logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.brand_logo_url} alt="" className="h-10 w-10 rounded-xl object-contain bg-white/5" />
            ) : (
              <div className="h-10 w-10 rounded-xl" style={{ background: accent }} />
            )}
            <div>
              <p className="text-sm font-semibold leading-tight text-white">{data.company_name}</p>
              <p className="text-xs text-slate-400">{data.brand_tagline || 'Managed hosting'}</p>
            </div>
          </a>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {site.nav.map((item) => (
              <a key={`${item.label}-${item.href}`} href={item.href} className="text-slate-300 hover:text-white">
                {item.label}
              </a>
            ))}
            <Link href="/portal/login/" className="text-slate-300 hover:text-white">
              Sign in
            </Link>
            <Link
              href={signup}
              className="rounded-full px-4 py-2 text-sm font-semibold"
              style={{ background: accent, color: ink }}
            >
              Create account
            </Link>
          </nav>
        </div>
      </header>

      <main id="top">
        <section className="relative overflow-hidden border-b border-white/10">
          <div
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              background: `radial-gradient(700px 280px at 15% 0%, ${accent}55, transparent 70%)`,
            }}
          />
          <div
            className={`relative mx-auto grid max-w-6xl gap-10 px-6 ${
              site.template === 'minimal'
                ? 'py-12'
                : site.template === 'studio'
                  ? 'py-20 lg:grid-cols-1 lg:py-28'
                  : 'py-16 lg:grid-cols-[1.2fr_0.8fr] lg:py-24'
            }`}
          >
            <div className="space-y-6">
              <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">
                {hideBrand ? 'Hosting' : 'Partner hosting'}
              </p>
              <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-white md:text-6xl">
                {site.heroHeadline}
              </h1>
              <p className="max-w-2xl text-lg leading-relaxed text-slate-300">{site.heroBody}</p>
              <div className="flex flex-wrap gap-3">
                <a
                  href="#plans"
                  className="rounded-full px-5 py-2.5 text-sm font-semibold"
                  style={{ background: accent, color: ink }}
                >
                  {site.ctaLabel}
                </a>
                <Link href={signup} className="rounded-full border border-white/15 px-5 py-2.5 text-sm text-white">
                  Create account
                </Link>
              </div>
            </div>
            <aside className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 space-y-4">
              <p className="text-sm font-semibold text-white">Order with a named office</p>
              <ul className="space-y-3 text-sm text-slate-300">
                <li>List prices stay in INR on this catalog.</li>
                <li>Checkout and invoices stay on VaultHost.</li>
                <li>Tax follows the buyer billing country.</li>
                <li>Staff fulfill the order after payment.</li>
              </ul>
              <a href="#plans" className="inline-flex text-sm font-semibold" style={{ color: accent }}>
                See every published plan
              </a>
            </aside>
          </div>
        </section>

        <div className="mx-auto max-w-6xl space-y-20 px-6 py-16">
          {site.featureCards.length > 0 && (
            <section className="grid gap-4 md:grid-cols-3">
              {site.featureCards.map((card) => (
                <article key={card.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-2">
                  <h2 className="text-base font-semibold text-white">{card.title}</h2>
                  <p className="text-sm leading-relaxed text-slate-400">{card.body}</p>
                </article>
              ))}
            </section>
          )}

          {site.showCatalog && (
            <ResellerStorefrontCatalog
              catalog={data.catalog}
              accent={accent}
              ink={ink}
              empty={lookup.gate === 'empty'}
            />
          )}

          <section id="how" className="space-y-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Ordering</p>
              <h2 className="text-3xl font-semibold tracking-tight text-white">How a plan is bought</h2>
            </div>
            <div className="grid gap-4 md:grid-cols-4">
              {[
                { step: '01', title: 'Create an account', body: 'Sign up once. The same portal holds orders, invoices, and services.' },
                { step: '02', title: 'Choose a plan', body: 'Pick a list-price plan on this catalog. Checkout stays on VaultHost.' },
                { step: '03', title: 'Pay in INR', body: 'Tax follows the buyer billing country entered at checkout.' },
                { step: '04', title: 'Receive access', body: 'Staff fulfill the paid order and deliver credentials to the portal.' },
              ].map((item) => (
                <article key={item.step} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3">
                  <p className="text-xs font-semibold tracking-[0.16em]" style={{ color: accent }}>
                    {item.step}
                  </p>
                  <h3 className="text-base font-semibold text-white">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-slate-400">{item.body}</p>
                </article>
              ))}
            </div>
          </section>
        </div>
      </main>

      {site.showSupport && (
        <footer id="support" className="border-t border-white/10 bg-[#05080e]">
          <div className="mx-auto grid max-w-6xl gap-8 px-6 py-14 md:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-3">
              <p className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Support</p>
              <h2 className="text-3xl font-semibold tracking-tight text-white">Talk to this office</h2>
              <p className="max-w-xl text-sm leading-relaxed text-slate-400">
                Use the contacts below for sales and service questions. Signed-in customers can also open the portal
                for invoices and tickets.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <a
                  href={`mailto:${supportEmail}`}
                  className="rounded-full px-4 py-2 text-sm font-semibold"
                  style={{ background: accent, color: ink }}
                >
                  Email support
                </a>
                <Link href="/portal/login/" className="rounded-full border border-white/15 px-4 py-2 text-sm text-white">
                  Open portal
                </Link>
              </div>
            </div>
            <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-slate-300">
              <p>
                <span className="block text-xs uppercase tracking-wide text-slate-500">Email</span>
                <a href={`mailto:${supportEmail}`} className="text-white hover:underline">
                  {supportEmail}
                </a>
              </p>
              {!hideBrand ? (
                <>
                  <p>
                    <span className="block text-xs uppercase tracking-wide text-slate-500">Phone</span>
                    <a href={`tel:${CONTACT.phone.primary.replace(/\s/g, '')}`} className="text-white hover:underline">
                      {CONTACT.phone.primary}
                    </a>
                  </p>
                  <p>
                    <span className="block text-xs uppercase tracking-wide text-slate-500">WhatsApp</span>
                    <a href={CONTACT.whatsapp.url} className="text-white hover:underline">
                      {CONTACT.phone.primary}
                    </a>
                  </p>
                </>
              ) : null}
              {data.brand_website_url ? (
                <p>
                  <span className="block text-xs uppercase tracking-wide text-slate-500">Website</span>
                  <a href={data.brand_website_url} className="text-white hover:underline">
                    {data.brand_website_url}
                  </a>
                </p>
              ) : null}
            </div>
          </div>
          <div className="border-t border-white/10">
            <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-5 text-xs text-slate-500 md:flex-row md:items-center md:justify-between">
              <p>
                © {year} {data.company_name}. {site.footerNote}
              </p>
              {!hideBrand ? (
                <p>
                  Fulfilled by {CONTACT.company.brand} / {CONTACT.company.platform}. Checkout stays on VaultHost.
                </p>
              ) : null}
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
