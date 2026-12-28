'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ResellerSiteConfig, ResellerSiteTemplate } from '@/lib/modules/reseller/site';
import type { ResellerDomainDesk } from '@/lib/modules/reseller/domain-desk';

export function ResellerWebsiteDesk({
  blocked,
  companyName,
  storefrontHref,
  licenseCustomDomain,
  licenseHideBrand,
  initialConfig,
  initialDomain,
  post,
  onSaved,
}: {
  blocked: boolean;
  companyName: string;
  storefrontHref: string | null;
  licenseCustomDomain: boolean;
  licenseHideBrand: boolean;
  initialConfig: ResellerSiteConfig;
  initialDomain: ResellerDomainDesk;
  post: (body: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
  onSaved: () => void;
}) {
  const [config, setConfig] = useState(initialConfig);
  const [domain, setDomain] = useState(initialDomain);
  const [hostDraft, setHostDraft] = useState(initialDomain.customDomain || '');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const configKey = JSON.stringify(initialConfig);
  const domainKey = JSON.stringify(initialDomain);

  useEffect(() => {
    setConfig(initialConfig);
    // Reload only when the stored snapshot actually changes, not on a new object identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configKey]);

  useEffect(() => {
    setDomain(initialDomain);
    setHostDraft(initialDomain.customDomain || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [domainKey]);

  return (
    <section className="space-y-6">
      <div className="console-header">
        <div>
          <h1>Website</h1>
          <p>
            Publish a partner site with your copy, template, and catalog. Plans still check out on VaultHost.
            {storefrontHref ? (
              <>
                {' '}
                Live path:{' '}
                <Link href={storefrontHref} className="text-signal font-mono">
                  {storefrontHref}
                </Link>
              </>
            ) : null}
          </p>
        </div>
      </div>

      <form
        className="grid gap-3 lg:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (saving) return;
          setSaving(true);
          setNote('');
          try {
            const json = await post({ action: 'save_site', config });
            if (json?.ok) {
              setNote('Website saved');
              onSaved();
            } else {
              setNote('Website could not be saved. The form still has your edits.');
            }
          } finally {
            setSaving(false);
          }
        }}
      >
        <label className="text-xs text-muted-foreground space-y-1">
          Template
          <select
            value={config.template}
            disabled={blocked}
            onChange={(e) => setConfig({ ...config, template: e.target.value as ResellerSiteTemplate })}
            className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="console">Console — dense catalog</option>
            <option value="studio">Studio — wide hero</option>
            <option value="minimal">Minimal — type-first</option>
          </select>
        </label>
        <label className="text-xs text-muted-foreground space-y-1">
          Hero headline
          <input
            value={config.heroHeadline}
            disabled={blocked}
            onChange={(e) => setConfig({ ...config, heroHeadline: e.target.value })}
            className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs text-muted-foreground space-y-1 lg:col-span-2">
          Hero body
          <textarea
            value={config.heroBody}
            disabled={blocked}
            onChange={(e) => setConfig({ ...config, heroBody: e.target.value })}
            className="w-full rounded border border-border bg-background px-3 py-2 text-sm min-h-[72px]"
          />
        </label>
        <label className="text-xs text-muted-foreground space-y-1">
          Call to action
          <input
            value={config.ctaLabel}
            disabled={blocked}
            onChange={(e) => setConfig({ ...config, ctaLabel: e.target.value })}
            className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs text-muted-foreground space-y-1">
          Footer note
          <input
            value={config.footerNote}
            disabled={blocked}
            onChange={(e) => setConfig({ ...config, footerNote: e.target.value })}
            className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={config.published}
            disabled={blocked}
            onChange={(e) => setConfig({ ...config, published: e.target.checked })}
          />
          Publish site
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={config.showCatalog}
            disabled={blocked}
            onChange={(e) => setConfig({ ...config, showCatalog: e.target.checked })}
          />
          Show plan catalog
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={config.showSupport}
            disabled={blocked}
            onChange={(e) => setConfig({ ...config, showSupport: e.target.checked })}
          />
          Show support block
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={config.hidePlatformBrand}
            disabled={blocked || !licenseHideBrand}
            onChange={(e) => setConfig({ ...config, hidePlatformBrand: e.target.checked })}
          />
          Hide platform brand on the public site
        </label>
        {!licenseHideBrand && (
          <p className="text-xs text-muted-foreground lg:col-span-2">
            Hiding the platform brand requires a Pro or Business panel license.{' '}
            <Link href="/vaulthost/checkout?plan=reseller-panel-license-pro&billing=monthly" className="text-signal underline">
              Upgrade to Pro
            </Link>
          </p>
        )}
        <div className="lg:col-span-2 space-y-2">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Site navigation</p>
          {config.nav.map((item, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-2">
              <input
                value={item.label}
                disabled={blocked}
                onChange={(e) => {
                  const nav = config.nav.slice();
                  nav[index] = { ...item, label: e.target.value };
                  setConfig({ ...config, nav });
                }}
                className="rounded border border-border bg-background px-3 py-2 text-sm"
                aria-label={`Navigation label ${index + 1}`}
              />
              <input
                value={item.href}
                disabled={blocked}
                onChange={(e) => {
                  const nav = config.nav.slice();
                  nav[index] = { ...item, href: e.target.value };
                  setConfig({ ...config, nav });
                }}
                className="rounded border border-border bg-background px-3 py-2 text-sm"
                aria-label={`Navigation href ${index + 1}`}
              />
            </div>
          ))}
        </div>
        <div className="lg:col-span-2 space-y-2">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Feature cards</p>
          {config.featureCards.map((card, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-2">
              <input
                value={card.title}
                disabled={blocked}
                onChange={(e) => {
                  const featureCards = config.featureCards.slice();
                  featureCards[index] = { ...card, title: e.target.value };
                  setConfig({ ...config, featureCards });
                }}
                className="rounded border border-border bg-background px-3 py-2 text-sm"
              />
              <input
                value={card.body}
                disabled={blocked}
                onChange={(e) => {
                  const featureCards = config.featureCards.slice();
                  featureCards[index] = { ...card, body: e.target.value };
                  setConfig({ ...config, featureCards });
                }}
                className="rounded border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          ))}
        </div>
        <button
          type="submit"
          disabled={blocked || saving}
          className="w-fit rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save website'}
        </button>
      </form>

      <div className="rounded border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Custom domain</h2>
        <p className="text-xs text-muted-foreground">{domain.note}</p>
        {!licenseCustomDomain && (
          <p className="text-xs text-amber-400">
            Custom domains require a Pro or Business panel license.{' '}
            <Link href="/vaulthost/checkout?plan=reseller-panel-license-pro&billing=monthly" className="underline">
              Upgrade to Pro
            </Link>
            {' · '}
            <Link href="/vaulthost/checkout?plan=reseller-panel-license-business&billing=monthly" className="underline">
              Upgrade to Business
            </Link>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <input
            value={hostDraft}
            disabled={blocked || !licenseCustomDomain}
            onChange={(e) => setHostDraft(e.target.value)}
            placeholder="www.yourbrand.com"
            className="rounded border border-border bg-background px-3 py-2 text-sm min-w-[220px]"
          />
          <button
            type="button"
            disabled={blocked || !licenseCustomDomain}
            className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
            onClick={async () => {
              const json = await post({ action: 'attach_domain', domain: hostDraft });
              if (json?.domain) {
                setDomain(json.domain as ResellerDomainDesk);
                setNote('Hostname attached. Add the DNS records, then verify.');
                onSaved();
              }
            }}
          >
            Attach hostname
          </button>
          <button
            type="button"
            disabled={blocked || !domain.customDomain}
            className="rounded border border-border px-3 py-2 text-sm disabled:opacity-50"
            onClick={async () => {
              const json = await post({ action: 'verify_domain' });
              if (json?.domain) {
                setDomain(json.domain as ResellerDomainDesk);
                setNote('Hostname verified. Add it on the platform edge for TLS.');
                onSaved();
              }
            }}
          >
            Verify DNS
          </button>
          <button
            type="button"
            disabled={blocked || !domain.customDomain}
            className="rounded border border-border px-3 py-2 text-sm disabled:opacity-50"
            onClick={async () => {
              const json = await post({ action: 'clear_domain' });
              if (json?.domain) {
                setDomain(json.domain as ResellerDomainDesk);
                setHostDraft('');
                setNote('Hostname removed');
                onSaved();
              }
            }}
          >
            Remove
          </button>
        </div>
        {domain.customDomain && (
          <dl className="text-xs font-mono space-y-1">
            <div>Status: {domain.domainStatus}</div>
            <div>
              CNAME {domain.customDomain} → {domain.cnameTarget}
            </div>
            {domain.txtHost && domain.txtValue && (
              <div>
                TXT {domain.txtHost} = {domain.txtValue}
              </div>
            )}
          </dl>
        )}
        <p className="text-xs text-muted-foreground">
          {companyName} keeps merchant-of-record checkout on VaultHost. A custom hostname serves this website only.
        </p>
      </div>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      {storefrontHref ? (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold">Live preview</h2>
          <p className="text-xs text-muted-foreground">This frame loads the published storefront. Unsaved edits appear after Save website.</p>
          <iframe title="Website preview" src={storefrontHref} className="h-[420px] w-full rounded border border-border bg-background" />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Assign a storefront slug to preview the public site.</p>
      )}
    </section>
  );
}
