'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';
import { BrandChromePreview } from '@/components/portal/BrandChromePreview';
import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { RefreshCw, Loader2 } from 'lucide-react';

type BrandRow = {
  id: string;
  company_name: string;
  status: string;
  brand_logo_url: string | null;
  brand_support_email: string | null;
  brand_primary_color: string | null;
  brand_tagline: string | null;
  brand_website_url: string | null;
  user_id: string;
};

export default function AdminBrandReviewPage() {
  const context = useAdmin();
  const [rows, setRows] = useState<BrandRow[]>([]);
  const [selected, setSelected] = useState<BrandRow | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const desk = useAutoDesk(rows, 'brand-review');

  const load = useCallback(async () => {
    setBusy(true);
    setMsg('');
    const res = await adminFetch('list-reseller-brands', {});
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Failed');
      return;
    }
    setRows(((json as { brands?: BrandRow[] }).brands || []) as BrandRow[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!context) return null;

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Reseller brand review</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Review co-brand kits that drive linked-customer portal chrome. Clear a kit if the logo, color, or support
            email should not stay live. Custom domain / MoR is not editable here.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void load()}
          className="rounded border px-3 py-1.5 text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh
        </button>
      </div>
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <AutoToolbar desk={desk} placeholder="Search brand, status, or email" />
      <div className="grid lg:grid-cols-2 gap-4">
        <ul className="space-y-2 max-h-[28rem] overflow-auto">
          {desk.visible.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setSelected(r)}
                className={`w-full text-left rounded-xl border p-3 text-sm ${
                  selected?.id === r.id ? 'border-signal bg-signal/5' : 'border-border hover:bg-muted/30'
                }`}
              >
                <p className="font-medium">{r.company_name}</p>
                <p className="text-[10px] font-mono text-muted-foreground">
                  {r.status} · {r.brand_primary_color || 'no color'} · {r.brand_support_email || 'no support email'}
                </p>
              </button>
            </li>
          ))}
          {desk.visible.length === 0 && (
            <p className="text-sm text-muted-foreground">No reseller brand kits match.</p>
          )}
        </ul>
        <DeskPager desk={desk} />
        <div>
          {selected ? (
            <div className="space-y-3">
              <BrandChromePreview
                displayName={selected.company_name}
                logoUrl={selected.brand_logo_url}
                primaryColor={selected.brand_primary_color}
                tagline={selected.brand_tagline}
                supportEmail={selected.brand_support_email}
              />
              <p className="text-xs font-mono text-muted-foreground break-all">
                website: {selected.brand_website_url || '—'}
                <br />
                logo: {selected.brand_logo_url || '—'}
                <br />
                reseller: {selected.id}
              </p>
              <button
                type="button"
                disabled={busy}
                className="rounded border px-3 py-1.5 text-sm text-red-500 disabled:opacity-50"
                onClick={async () => {
                  if (!window.confirm(`Clear the brand kit for ${selected.company_name}? Linked customers fall back to platform chrome.`)) return;
                  setBusy(true);
                  const res = await adminFetch('clear-reseller-brand', { resellerId: selected.id });
                  const json = await res.json().catch(() => ({}));
                  setBusy(false);
                  setMsg(res.ok ? 'Brand kit cleared. The storefront falls back to platform chrome.' : (json as { error?: string }).error || 'Could not clear brand');
                  if (res.ok) {
                    setSelected(null);
                    await load();
                  }
                }}
              >
                Clear brand kit
              </button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Select a reseller to preview chrome.</p>
          )}
        </div>
      </div>
    </div>
  );
}
