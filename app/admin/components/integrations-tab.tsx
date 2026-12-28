'use client';

import { useState, useEffect } from 'react';
import { adminFetch } from './admin-fetch';
import { Loader2, Link as LinkIcon, Save, Webhook } from 'lucide-react';

export function IntegrationsTab({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  const fetchSettings = async () => {
    setLoading(true);
    setLoadError('');
    const res = await adminFetch('get-integrations');
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setSettings(data.data || {});
    } else {
      setSettings(null);
      setLoadError(data.error || 'Integrations could not be loaded');
    }
    setLoading(false);
  };

  useEffect(() => {
    void fetchSettings();
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    const odooUrl = String(settings.odoo_url || '').trim();
    if (odooUrl && !/^https?:\/\//i.test(odooUrl)) {
      showToast('error', 'Odoo URL must start with http(s)');
      return;
    }
    setSaving(true);
    const res = await adminFetch('save-integrations', { settings });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast('success', 'Integrations saved');
      if (body.data) setSettings(body.data);
      else void fetchSettings();
    } else {
      showToast('error', body.error || 'Save failed');
    }
    setSaving(false);
  };

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  if (loadError || !settings) {
    return (
      <div className="py-16 text-center space-y-3">
        <p className="text-[13px] text-red-400">{loadError || 'Integrations could not be loaded'}</p>
        <button type="button" className="underline text-[13px]" onClick={() => void fetchSettings()}>Retry</button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl space-y-4 animate-fade-in">
      <div className="flex items-center justify-between pb-4 border-b border-border/50">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Integrations</h1>
          <p className="text-[13px] text-muted-foreground mt-1">Stored connection fields. Saving them does not start a live CRM or webhook worker.</p>
        </div>
        <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-2 px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-[12px] font-medium hover:bg-primary/90 disabled:opacity-50">
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save Changes
        </button>
      </div>

      <div className="rounded-lg bg-background border border-border shadow-sm p-4">
        <div className="flex items-center gap-3 mb-3">
          <LinkIcon className="h-4 w-4 text-muted-foreground" />
          <div>
            <h3 className="font-medium text-[13px]">Odoo Community CRM</h3>
            <p className="text-[11px] text-muted-foreground">
              Disconnected. This server does not run an Odoo XML-RPC worker. Lead forms stay in the local inbox until a human wires Odoo with a CODEOWNERS decision.
            </p>
          </div>
        </div>
        <div className="space-y-3 mt-3 pt-3 border-t border-border/50">
          <div>
            <label className="text-[13px] font-medium mb-1 block text-muted-foreground">Odoo Base URL (stored only)</label>
            <input
              type="text"
              value={String(settings.odoo_url || '')}
              onChange={(e) => setSettings({ ...settings, odoo_url: e.target.value })}
              placeholder="https://odoo.example"
              className="input-base text-[13px] py-1.5"
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            Database name and API key fields are not edited here while the adapter is disconnected. Do not treat a saved URL as a live sync.
          </p>
        </div>
      </div>

      <div className="rounded-lg bg-background border border-border shadow-sm p-4">
        <div className="flex items-center gap-3">
          <Webhook className="h-4 w-4 text-muted-foreground" />
          <div>
            <h3 className="font-medium text-[13px]">Webhooks</h3>
            <p className="text-[11px] text-muted-foreground">
              There is no global order-completion toggle. Razorpay and Stripe webhook secrets live on Payments. Reseller webhook endpoints are minted from the reseller console.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
