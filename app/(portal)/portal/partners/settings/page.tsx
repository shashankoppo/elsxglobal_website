'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BrandChromePreview } from '@/components/portal/BrandChromePreview';
import { PARTNER_PROGRAMS, type PartnerProgramId } from '@/lib/partners/programs';

type Settings = {
  program: string;
  display_name?: string | null;
  support_email?: string | null;
  escalation_email?: string | null;
  timezone: string;
  preferred_locale: string;
  notify_orders: boolean;
  notify_payouts: boolean;
  notify_deal_rooms: boolean;
  allow_customer_invites: boolean;
  allow_api_keys: boolean;
  brand_logo_url?: string | null;
  brand_primary_color?: string | null;
  brand_tagline?: string | null;
  brand_website_url?: string | null;
  notes?: string | null;
};

export default function PartnerSettingsPage() {
  const [program, setProgram] = useState<PartnerProgramId>('reseller');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [deskOpen, setDeskOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');

  async function load(prog: PartnerProgramId = program) {
    setSettings(null);
    setMsg('');
    setLoadError('');
    const [settingsRes, opsRes] = await Promise.all([
      fetch(`/api/portal/partner-settings?program=${prog}`),
      fetch('/api/portal/partner-ops'),
    ]);
    const json = await settingsRes.json().catch(() => ({}));
    const opsJson = await opsRes.json().catch(() => ({}));
    const openPrograms = ((opsJson as { data?: { openPrograms?: string[] } }).data?.openPrograms || []) as string[];
    setDeskOpen(openPrograms.includes(prog));
    if (settingsRes.ok) {
      setSettings(json.data?.settings || { program: prog, timezone: 'Asia/Kolkata', preferred_locale: 'en-IN', notify_orders: true, notify_payouts: true, notify_deal_rooms: true, allow_customer_invites: false, allow_api_keys: false });
    } else {
      setLoadError(json.error || 'Failed to load settings');
    }
  }

  useEffect(() => {
    void load(program);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [program]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setBusy(true);
    setMsg('');
    const res = await fetch('/api/portal/partner-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg(json.error || 'Save failed');
      return;
    }
    setSettings(json.data.settings);
    setMsg('Saved — brand mirrors to reseller kit when linked');
  }

  if (loadError) {
    return (
      <div className="p-6 space-y-3">
        <p className="text-sm text-red-400">{loadError}</p>
        <button type="button" className="underline text-sm" onClick={() => void load(program)}>Retry</button>
      </div>
    );
  }

  if (!settings) {
    return <div className="p-6 text-sm text-muted-foreground">Loading settings…</div>;
  }

  function field(key: keyof Settings, label: string, type: 'text' | 'checkbox' = 'text') {
    const s = settings;
    if (!s) return null;
    if (type === 'checkbox') {
      return (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={Boolean(s[key])}
            disabled={!deskOpen}
            onChange={(e) => setSettings({ ...s, [key]: e.target.checked })}
          />
          {label}
        </label>
      );
    }
    return (
      <label className="block text-sm space-y-1">
        <span className="text-muted-foreground">{label}</span>
        <input
          className="w-full rounded border px-3 py-2 bg-background"
          value={String(s[key] ?? '')}
          disabled={!deskOpen}
          onChange={(e) => setSettings({ ...s, [key]: e.target.value })}
        />
      </label>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Collaboration settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Per-program notifications, brand kit, and deal-room preferences. Brand fields mirror to the reseller row when
          program is reseller — not custom-domain MoR.
        </p>
        <label className="mt-3 block text-sm space-y-1 max-w-sm">
          <span className="text-muted-foreground">Program</span>
          <select
            className="w-full rounded border px-3 py-2 bg-background"
            value={program}
            onChange={(e) => setProgram(e.target.value as PartnerProgramId)}
          >
            {PARTNER_PROGRAMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs mt-2">
          <Link href="/portal/partners" className="text-signal underline">
            Programs
          </Link>
          {' · '}
          <Link href="/portal/reseller" className="text-signal underline">
            Reseller console
          </Link>
          {' · '}
          <Link href="/portal/deal-room" className="text-signal underline">
            Deal rooms
          </Link>
          {' · '}
          <Link href="/vaulthost/kb/reseller-brand-portal-chrome" className="text-signal underline">
            Brand chrome guide
          </Link>
        </p>
      </div>

      <BrandChromePreview
        displayName={settings.display_name || 'Partner'}
        logoUrl={settings.brand_logo_url}
        primaryColor={settings.brand_primary_color}
        tagline={settings.brand_tagline}
        supportEmail={settings.support_email}
      />

      {!deskOpen && (
        <p className="text-sm text-muted-foreground">
          Staff must approve this program before collaboration settings open.{' '}
          <Link href="/portal/partners" className="text-signal underline">
            Open partner programs
          </Link>
          .
        </p>
      )}
      <form onSubmit={save} className="space-y-4 rounded-xl border border-border p-4">
        {field('display_name', 'Display name')}
        {field('support_email', 'Support email')}
        {field('escalation_email', 'Escalation email')}
        {field('timezone', 'Timezone')}
        {field('preferred_locale', 'Locale (en-IN / en-GB / en-US)')}
        {field('brand_logo_url', 'Brand logo URL (https)')}
        {field('brand_primary_color', 'Brand primary color (#RRGGBB)')}
        {field('brand_tagline', 'Brand tagline')}
        {field('brand_website_url', 'Brand website (https)')}
        <div className="space-y-2 pt-2 border-t border-border">
          {field('notify_orders', 'Notify on orders', 'checkbox')}
          {field('notify_payouts', 'Notify on payouts', 'checkbox')}
          {field('notify_deal_rooms', 'Notify on deal-room activity', 'checkbox')}
          {field('allow_customer_invites', 'Allow customer invites', 'checkbox')}
          {field('allow_api_keys', 'Allow API keys', 'checkbox')}
        </div>
        <label className="block text-sm space-y-1">
          <span className="text-muted-foreground">Internal notes</span>
          <textarea
            className="w-full rounded border px-3 py-2 bg-background"
            rows={3}
            value={settings.notes || ''}
            disabled={!deskOpen}
            onChange={(e) => setSettings({ ...settings, notes: e.target.value })}
          />
        </label>
        <button
          type="submit"
          disabled={busy || !deskOpen}
          className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold disabled:opacity-50"
        >
          Save settings
        </button>
      </form>
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
    </div>
  );
}
